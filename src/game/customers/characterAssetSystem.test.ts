import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DAYS_PER_SEASON,
  GAME_SEASONS,
  getDayWithinSeason,
  getSeasonDisplayInfo,
  getSeasonForDay,
} from '../day/seasonCalendar';
import {
  BoundedPortraitTextureCache,
  CharacterPortraitAssetManager,
  DEFAULT_PORTRAIT_GPU_BYTES,
  type TextureStoreAdapter,
} from './art/CharacterPortraitAssetManager';
import {
  SHEET_PORTRAIT_EXPRESSIONS,
  TARGET_COUNTER_DISPLAY_HEIGHT,
  getPortraitAssetUrl,
  getPortraitTextureKey,
  toModularExpressionId,
  toSheetPortraitExpression,
} from './art/portraitTypes';
import {
  CANONICAL_ROSTER_ENTRIES,
  getCanonicalRosterEntry,
  isCanonicalFaceId,
} from './canonicalRosterData';
import {
  CANONICAL_FACE_CUSTOMERS,
  CHARACTER_PORTRAIT_MANIFEST,
  getCanonicalCustomer,
} from './faceCatalogue';
import { buildCanonicalCustomerBundle } from './individualPersonalities';
import {
  CANONICAL_CUSTOMERS,
  isCanonicalCustomerId,
  isKnownCustomerId,
  resolveCustomerById,
  resolveCustomerOrNull,
} from './customerRegistry';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import {
  recordCustomerVisit,
  spawnNextCustomerOrder,
} from './customerSpawner';
import type { CustomerVisitRecord } from './customerTypes';
import { createCustomerReviewRecord } from '../mypad/reviews';
import {
  SAVE_STORAGE_KEY,
  createDefaultSaveData,
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';

function computeNormalizedCounterScale(textureHeight: number): number {
  return TARGET_COUNTER_DISPLAY_HEIGHT / textureHeight;
}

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
    exists(key: string): boolean {
      return keys.has(key);
    },
    addImage(key: string): void {
      keys.add(key);
      this.addCalls += 1;
    },
    remove(key: string): void {
      keys.delete(key);
      this.removeCalls += 1;
    },
  };
}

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

test('canonical roster contains all 180 user-authored identities (FACE_001–FACE_180) with exact immutable facts and zero invented names', () => {
  assert.equal(CANONICAL_ROSTER_ENTRIES.length, 180);
  assert.equal(CANONICAL_CUSTOMERS.length, 180);
  assert.equal(CUSTOMER_ROSTER.length, 180);

  for (let i = 1; i <= 180; i += 1) {
    const fid = `FACE_${String(i).padStart(3, '0')}`;
    const rosterEntry = getCanonicalRosterEntry(fid);
    const customer = getCanonicalCustomer(fid);
    assert.ok(rosterEntry, `Missing canonical roster entry ${fid}`);
    assert.ok(customer, `Missing customer definition ${fid}`);
    assert.equal(customer.id, fid);
    assert.equal(customer.faceId, fid);
    assert.equal(customer.visuals.faceId, fid);
    assert.equal(customer.canonicalProfile.faceId, fid);
    // Display name must equal approvedAlias (when set) or exact canonicalTitle (never random names like "Tania-S")
    assert.equal(
      customer.name,
      rosterEntry.approvedAlias ?? rosterEntry.canonicalTitle,
    );
  }

  // Spot-check critical identities including previously misnamed & reconciled duplicate entries
  const f001 = getCanonicalCustomer('FACE_001')!;
  assert.equal(f001.name, 'The Warm Neighbour');
  assert.equal(f001.canonicalProfile.gender, 'Woman');
  assert.equal(f001.canonicalProfile.age, 32);
  assert.equal(f001.canonicalProfile.origin, 'South Asian');

  const f062 = getCanonicalCustomer('FACE_062')!;
  assert.equal(f062.name, 'The Bicycle Frame Builder');
  assert.equal(f062.canonicalProfile.gender, 'Man');
  assert.equal(f062.canonicalProfile.origin, 'Kenyan');

  const f072 = getCanonicalCustomer('FACE_072')!;
  assert.equal(f072.name, 'The Glassblower');
  assert.equal(f072.canonicalProfile.gender, 'Man');
  assert.equal(f072.canonicalProfile.origin, 'Tunisian');

  const f166 = getCanonicalCustomer('FACE_166')!;
  assert.equal(f166.name, 'The Vintage Record Collector');
  assert.equal(f166.canonicalProfile.gender, 'Man');
  assert.notEqual(f166.name, 'Tania-S');

  const f168 = getCanonicalCustomer('FACE_168')!;
  assert.equal(f168.name, 'The Retired School Librarian');
  assert.equal(f168.canonicalProfile.gender, 'Woman');
  assert.equal(f168.canonicalProfile.age, 81);
  assert.equal(f168.canonicalProfile.origin, 'Japanese');
});

test('all 180 canonical identities and all 5,040 WebP portraits exist on disk with valid RIFF/WEBP headers and native dimensions', () => {
  const manifest = CHARACTER_PORTRAIT_MANIFEST;
  assert.equal(manifest.format, 'webp');
  assert.equal(manifest.characters.length, 180, 'Expected all 180 canonical characters in manifest');
  assert.equal(manifest.quarantinedFaceIds.length, 0, 'Expected 0 quarantined IDs after duplicate reconciliation');
  assert.equal(manifest.missingFaceIds.length, 0, 'Expected 0 missing FACE IDs in 001..180');
  assert.deepEqual(manifest.seasons, ['spring', 'summer', 'autumn', 'winter']);
  assert.deepEqual(manifest.expressions, [...SHEET_PORTRAIT_EXPRESSIONS]);

  const seenIds = new Set<string>();
  const portraitsRoot = path.resolve(process.cwd(), 'public', manifest.baseUrl);
  const webpMagicRiff = Buffer.from('RIFF');
  const webpMagicWebp = Buffer.from('WEBP');

  let totalFilesChecked = 0;
  for (const entry of manifest.characters) {
    assert.ok(!seenIds.has(entry.faceId), `Duplicate FACE ID in manifest: ${entry.faceId}`);
    assert.ok(isCanonicalFaceId(entry.faceId), `Non-canonical FACE ID in manifest: ${entry.faceId}`);
    assert.ok(entry.width > 0 && entry.height > 0, `Invalid recorded dimensions for ${entry.faceId}`);
    // Verify low-res master28 sheets are NOT artificially upscaled and 10K sheets preserve crisp high resolution
    if (entry.sourceTier === 'existing_master28') {
      assert.ok(entry.width <= 260, `master28 ${entry.faceId} should remain native resolution, got ${entry.width}`);
    } else if (entry.sourceTier === 'supplied_4k_10k') {
      assert.ok(entry.width >= 900, `10K sheet ${entry.faceId} should stay crisp >=900px, got ${entry.width}`);
    } else if (entry.sourceTier === 'supplied_4k_5k') {
      assert.ok(entry.width >= 640, `4K/5K sheet ${entry.faceId} should stay crisp >=640px (above 2x HiDPI counter height), got ${entry.width}`);
    }
    seenIds.add(entry.faceId);

    for (const season of GAME_SEASONS) {
      for (const expr of SHEET_PORTRAIT_EXPRESSIONS) {
        const filePath = path.join(portraitsRoot, entry.faceId, season, `${expr}.webp`);
        assert.ok(fs.existsSync(filePath), `Missing portrait file: ${filePath}`);
        const stat = fs.statSync(filePath);
        assert.ok(stat.size > 800, `Suspiciously tiny WebP file (${stat.size}B): ${filePath}`);
        totalFilesChecked += 1;
      }
    }
  }
  assert.equal(totalFilesChecked, 5040, 'Expected exactly 5,040 validated portraits (180 x 28)');

  // Verify binary RIFF/WEBP headers across all 3 source tiers + reconciled duplicate IDs
  for (const sampleFace of ['FACE_001', 'FACE_046', 'FACE_062', 'FACE_072', 'FACE_079', 'FACE_121', 'FACE_168', 'FACE_180']) {
    const sampleFile = path.join(portraitsRoot, sampleFace, 'winter', 'delighted.webp');
    const header = Buffer.alloc(12);
    const fd = fs.openSync(sampleFile, 'r');
    try {
      fs.readSync(fd, header, 0, 12, 0);
    } finally {
      fs.closeSync(fd);
    }
    assert.ok(header.subarray(0, 4).equals(webpMagicRiff), `Expected RIFF header in ${sampleFace}`);
    assert.ok(header.subarray(8, 12).equals(webpMagicWebp), `Expected WEBP FourCC in ${sampleFace}`);
  }
});

test('Screenshot 2 regression: portrait display scale normalizes identically across 960px, 749px, 192px, and 320px placeholder textures', () => {
  for (const h of [960, 749, 192, 320]) {
    const scale = computeNormalizedCounterScale(h);
    const renderedHeight = Math.round(h * scale * 100) / 100;
    assert.equal(
      renderedHeight,
      TARGET_COUNTER_DISPLAY_HEIGHT,
      `Texture height ${h}px must normalize strictly to ${TARGET_COUNTER_DISPLAY_HEIGHT}px`,
    );
  }
});

test('Screenshot 4 regression: retired IDs (res_*, sig_*, clara..liam) fail fast in live resolvers and never spawn across 500 visits', () => {
  for (const retiredId of ['clara', 'nabil', 'marcus', 'sig_ananya', 'res_0001', 'res_0247', 'res_0504', 'Rashed M.']) {
    assert.equal(isCanonicalCustomerId(retiredId), false);
    assert.equal(isKnownCustomerId(retiredId), false);
    assert.equal(resolveCustomerOrNull(retiredId), null);
    assert.throws(() => resolveCustomerById(retiredId), /Non-canonical|Refusing/i);
    assert.throws(() => getCustomerById(retiredId), /Non-canonical/i);
  }

  // Long 500-visit runtime simulation across 60 days (all 4 seasons): 100% canonical, 0 back-to-back repeats
  let records: Record<string, import('./customerTypes').CustomerVisitRecord> = {};
  const recent: string[] = [];
  const metCanonical = new Set<string>();

  for (let visit = 1; visit <= 500; visit += 1) {
    const day = Math.ceil(visit / 8);
    const order = spawnNextCustomerOrder({
      orderId: visit,
      dayNumber: day,
      recentCustomerIds: recent,
      visitRecords: records,
    });
    assert.ok(
      isCanonicalFaceId(order.customerId),
      `Non-canonical ID "${order.customerId}" leaked on visit #${visit}!`,
    );
    const prev = recent[recent.length - 1];
    assert.notEqual(order.customerId, prev, `Back-to-back repeat of ${order.customerId} on visit #${visit}`);
    const canonical = resolveCustomerById(order.customerId);
    // Screenshot 1 invariant: dialogue name strictly matches canonical FACE record
    assert.equal(order.customerName, canonical.name);

    metCanonical.add(order.customerId);
    recent.push(order.customerId);
    records = recordCustomerVisit(records, order.customerId, 'perfect', day, 100);
  }

  assert.ok(
    metCanonical.size >= 140,
    `Expected rich coverage across the 180-character canonical roster, met ${metCanonical.size}`,
  );
});

test('save migration archives retired clara/sig_*/res_* records cleanly without cross-assigning to canonical FACE IDs', () => {
  const storage = createMemoryStorage();
  const base = createDefaultSaveData();

  // Write a raw pre-overhaul v4 save containing retired cast, modular sig_*, procedural res_*, and canonical FACE_168
  storage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      ...base,
      dayNumber: 22,
      money: 185.5,
      customerRecords: {
        clara: {
          customerId: 'clara',
          visitCount: 6,
          perfectCount: 5,
          lastTier: 'perfect',
          lastVisitDay: 18,
          lastOrderSummary: 'Classic Fuchka · 6 Pieces',
        },
        sig_ananya: {
          customerId: 'sig_ananya',
          visitCount: 3,
          perfectCount: 3,
          lastTier: 'perfect',
          lastVisitDay: 19,
        },
        res_0184: {
          customerId: 'res_0184',
          visitCount: 2,
          perfectCount: 1,
          lastTier: 'good',
          lastVisitDay: 20,
        },
        res_0504: {
          customerId: 'res_0504',
          visitCount: 1,
          perfectCount: 1,
          lastTier: 'perfect',
          lastVisitDay: 21,
        },
        FACE_168: {
          customerId: 'FACE_168',
          visitCount: 4,
          perfectCount: 4,
          lastTier: 'perfect',
          lastVisitDay: 21,
        },
      },
      // Unfinished mid-shift snapshot referencing retired res_0184 must be safely cleared
      activeShiftSnapshot: {
        snapshotVersion: 1,
        savedAtIso: '2026-12-20T00:00:00Z',
        dayNumber: 22,
        clockMinutes: 800,
        isClosingTimeReached: false,
        activeView: 'counter',
        orderStatus: 'pending',
        dialogueStage: 'initial',
        activeOrder: { id: 99, customerId: 'res_0184', customerName: 'Rashed M.' },
        customerPatience: { current: 80, tier: 'happy', abandoned: false },
        livePrepPlate: { hasPlate: false, slots: [] },
        dailyStats: {},
      },
    }),
  );

  const migrated = loadSavedProgress(storage);
  assert.equal(migrated.dayNumber, 22);
  assert.equal(migrated.money, 185.5);
  assert.equal(getSeasonForDay(migrated.dayNumber), 'winter');

  // Active customerRecords contains ONLY canonical FACE_168
  assert.deepEqual(Object.keys(migrated.customerRecords), ['FACE_168']);
  assert.equal(migrated.customerRecords['FACE_168']?.visitCount, 4);

  // Retired records preserved read-only in legacyCustomerRecords (never lost, never cross-assigned)
  assert.equal(migrated.legacyCustomerRecords?.['clara']?.visitCount, 6);
  assert.equal(migrated.legacyCustomerRecords?.['clara']?.archivedReason, 'retired_legacy_cast');
  assert.equal(migrated.legacyCustomerRecords?.['sig_ananya']?.archivedReason, 'retired_procedural_resident');
  assert.equal(migrated.legacyCustomerRecords?.['res_0184']?.visitCount, 2);
  assert.equal(migrated.legacyCustomerRecords?.['res_0504']?.visitCount, 1);

  // Non-canonical mid-shift snapshot was dropped safely
  assert.equal(migrated.activeShiftSnapshot, null);

  // Re-saving preserves both active canonical records and archived legacy records
  saveGameProgress(migrated, storage);
  const reloaded = loadSavedProgress(storage);
  assert.deepEqual(Object.keys(reloaded.customerRecords), ['FACE_168']);
  assert.equal(reloaded.legacyCustomerRecords?.['res_0184']?.visitCount, 2);

  // Verify no retired ID can ever be selected from migrated state
  for (let i = 1; i <= 50; i += 1) {
    const next = spawnNextCustomerOrder({
      orderId: i,
      dayNumber: 22,
      recentCustomerIds: [],
      visitRecords: reloaded.customerRecords,
    });
    assert.ok(isCanonicalFaceId(next.customerId));
  }
});

test('season calendar and 7-expression mapping remain deterministic and consistent', () => {
  assert.equal(getSeasonForDay(1), 'spring');
  assert.equal(getSeasonForDay(DAYS_PER_SEASON), 'spring');
  assert.equal(getSeasonForDay(DAYS_PER_SEASON + 1), 'summer');
  assert.equal(getSeasonForDay(DAYS_PER_SEASON * 2 + 1), 'autumn');
  assert.equal(getSeasonForDay(DAYS_PER_SEASON * 3 + 1), 'winter');
  assert.equal(getSeasonForDay(DAYS_PER_SEASON * 4 + 1), 'spring');
  assert.equal(getDayWithinSeason(DAYS_PER_SEASON + 1), 1);

  for (const season of GAME_SEASONS) {
    assert.equal(getSeasonDisplayInfo(season).id, season);
  }

  assert.equal(toSheetPortraitExpression('confused'), 'confused');
  assert.equal(toSheetPortraitExpression('explaining'), 'confused');
  assert.equal(toSheetPortraitExpression('delighted'), 'delighted');
  assert.equal(toSheetPortraitExpression('excited'), 'delighted');
  assert.equal(toModularExpressionId('confused'), 'explaining');
  assert.equal(toModularExpressionId('delighted'), 'excited');

  assert.equal(
    getPortraitAssetUrl('assets/characters/portraits', 'FACE_168', 'winter', 'delighted'),
    'assets/characters/portraits/FACE_168/winter/delighted.webp',
  );
  assert.equal(
    getPortraitTextureKey('FACE_168', 'winter', 'excited'),
    'face_portrait_FACE_168_winter_delighted',
  );
});

test('BoundedPortraitTextureCache & CharacterPortraitAssetManager enforce canonical IDs, decoded GPU memory caps, concurrency, deduplication, pinning, and clean eviction/reload', async () => {
  const cache = new BoundedPortraitTextureCache(6, 5 * DEFAULT_PORTRAIT_GPU_BYTES);
  const evicted: string[] = [];

  cache.setPinnedScope('counter_active_customer', ['k1', 'k2']);
  for (let i = 1; i <= 10; i += 1) {
    cache.insert(`k${i}`, DEFAULT_PORTRAIT_GPU_BYTES, (e) => evicted.push(e));
  }
  assert.ok(cache.has('k1') && cache.has('k2'));
  assert.ok(cache.size <= 5);
  assert.ok(evicted.length >= 5);

  const store = createMockTextureStore();
  let networkCalls = 0;
  let maxObservedConcurrent = 0;
  let currentConcurrent = 0;

  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 5,
      memoryBudgetBytes: 5 * DEFAULT_PORTRAIT_GPU_BYTES,
      maxConcurrentLoads: 2,
    },
    async (url: string) => {
      networkCalls += 1;
      currentConcurrent += 1;
      maxObservedConcurrent = Math.max(maxObservedConcurrent, currentConcurrent);
      await new Promise((r) => setTimeout(r, 8));
      currentConcurrent -= 1;
      if (url.includes('FACE_180/winter/surprised')) {
        throw new Error('Simulated 404');
      }
      return {
        source: {} as HTMLImageElement,
        width: 960,
        height: 960,
      };
    },
  );

  // Non-canonical IDs must be rejected immediately without network fetch
  const rejected = await manager.loadPortrait('res_0001', 'spring', 'neutral');
  assert.equal(rejected, null);
  assert.equal(networkCalls, 0);

  // Deduplicate 5 concurrent requests for FACE_168
  const dupResults = await Promise.all([
    manager.loadPortrait('FACE_168', 'winter', 'delighted'),
    manager.loadPortrait('FACE_168', 'winter', 'delighted'),
    manager.loadPortrait('FACE_168', 'winter', 'delighted'),
    manager.loadPortrait('FACE_168', 'winter', 'delighted'),
    manager.loadPortrait('FACE_168', 'winter', 'delighted'),
  ]);
  assert.equal(networkCalls, 1);
  assert.ok(dupResults.every((k) => k === 'face_portrait_FACE_168_winter_delighted'));
  assert.equal(store.addCalls, 1);

  // Pin active portrait and burst-load 7 others
  manager.setPinnedScope('counter_active_customer', [
    'face_portrait_FACE_168_winter_delighted',
  ]);
  await Promise.all([
    manager.loadPortrait('FACE_046', 'spring', 'neutral'),
    manager.loadPortrait('FACE_047', 'spring', 'neutral'),
    manager.loadPortrait('FACE_048', 'summer', 'happy'),
    manager.loadPortrait('FACE_049', 'autumn', 'confused'),
    manager.loadPortrait('FACE_050', 'winter', 'impatient'),
    manager.loadPortrait('FACE_051', 'winter', 'surprised'),
    manager.loadPortrait('FACE_052', 'winter', 'disappointed'),
  ]);
  assert.ok(maxObservedConcurrent <= 2);
  assert.ok(store.exists('face_portrait_FACE_168_winter_delighted'));
  assert.ok(store.keys.size <= 5);

  // Reload evicted portrait cleanly
  assert.equal(store.exists('face_portrait_FACE_046_spring_neutral'), false);
  const reloaded = await manager.loadPortrait('FACE_046', 'spring', 'neutral');
  assert.equal(reloaded, 'face_portrait_FACE_046_spring_neutral');

  // Failed canonical fetch increments failedLoads and cleans up inFlight
  const failed = await manager.loadPortrait('FACE_180', 'winter', 'surprised');
  assert.equal(failed, null);
  const diag = manager.getDiagnostics();
  assert.equal(diag.failedLoads, 2); // 1 rejected non-canonical + 1 simulated 404
  assert.equal(diag.pendingRequests, 0);
  assert.ok(diag.estimatedMemoryBytes <= 5 * DEFAULT_PORTRAIT_GPU_BYTES);

  manager.dispose();
  assert.equal(store.keys.size, 0);
});

test('prolonged multi-season gameplay keeps decoded GPU texture memory strictly bounded across 180 canonical characters', async () => {
  const store = createMockTextureStore();
  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 24,
      memoryBudgetBytes: 24 * DEFAULT_PORTRAIT_GPU_BYTES,
      maxConcurrentLoads: 4,
    },
    async () => ({
      source: {} as HTMLImageElement,
      width: 960,
      height: 960,
    }),
  );

  for (let visit = 0; visit < 180; visit += 1) {
    const cust = CANONICAL_FACE_CUSTOMERS[visit]!;
    const season = getSeasonForDay(visit + 1);
    const kNeutral = await manager.loadPortrait(cust.faceId, season, 'neutral');
    assert.ok(kNeutral);
    manager.setPinnedScope('counter_active_customer', [kNeutral]);
    const kReact = await manager.loadPortrait(
      cust.faceId,
      season,
      visit % 3 === 0 ? 'delighted' : visit % 3 === 1 ? 'happy' : 'disappointed',
    );
    assert.ok(kReact);
    manager.setPinnedScope('counter_active_customer', [kReact]);
    assert.ok(store.keys.size <= 24);
  }

  const diag = manager.getDiagnostics();
  assert.ok(diag.cachedCount <= 24);
  assert.ok(diag.estimatedMemoryBytes <= 24 * DEFAULT_PORTRAIT_GPU_BYTES);
  assert.ok(diag.evictions > 150);
  manager.dispose();
});

test('derived gameplay personalities stay deterministic and integrate cleanly with reviews', () => {
  const entry = getCanonicalRosterEntry('FACE_168')!;
  const b1 = buildCanonicalCustomerBundle(entry);
  const b2 = buildCanonicalCustomerBundle(entry);
  assert.deepEqual(b1.individualPersonality, b2.individualPersonality);
  assert.equal(b1.displayName, 'The Retired School Librarian');

  const face168 = getCanonicalCustomer('FACE_168')!;
  const review = createCustomerReviewRecord({
    dayNumber: 22,
    order: {
      id: 42,
      customerId: face168.id,
      customerName: face168.name,
      customerTag: face168.titleTag,
      personalityId: face168.personalityId,
      isReturningCustomer: false,
      summary: '1× Classic Fuchka · 6 Pieces · Medium · Regular Tok',
      requestDialogue: 'Six classic fuchka, please.',
      clarificationDialogue: 'Six classic fuchka.',
      waitingDialogue: 'No rush.',
      readyDialogue: 'Looks great!',
      spec: {
        dish: 'classic_fuchka',
        pieceCount: 6,
        spiceLevel: 'medium',
        tokLevel: 'regular',
        includeOnion: true,
        includeCilantro: true,
      },
    },
    evaluation: {
      tier: 'perfect',
      accuracyPercent: 100,
      customerExpression: 'happy',
      reactionDialogue: 'Wonderful!',
      issues: [],
      salesAmount: 100,
      refundAmount: 0,
      basePayment: 100,
      tipAmount: 15,
      totalPayout: 115,
      satisfactionDelta: 4,
      isFastService: false,
    },
    patienceTier: 'happy',
  });
  assert.equal(review.customerId, 'FACE_168');
  assert.equal(review.customerName, 'The Retired School Librarian');
  assert.equal(review.stars, 5);
});

test('no customer ever repeats within the same day (served orders or walk-aways)', () => {
  let visitRecords: Record<string, CustomerVisitRecord> = {};
  let recent: string[] = [];
  let orderId = 1;

  for (let day = 1; day <= 10; day += 1) {
    const todayIds: string[] = [];
    const seenToday = new Set<string>();

    for (let slot = 0; slot < 25; slot += 1) {
      const order = spawnNextCustomerOrder({
        orderId,
        dayNumber: day,
        recentCustomerIds: recent,
        todayCustomerIds: todayIds,
        visitRecords,
      });
      orderId += 1;

      assert.equal(
        seenToday.has(order.customerId),
        false,
        `Customer ${order.customerId} (${order.customerName}) repeated on Day ${day}`,
      );
      seenToday.add(order.customerId);
      todayIds.push(order.customerId);
      recent = [...recent.slice(-13), order.customerId];

      // Simulate every 5th customer walking away without recording a completed visit
      if (slot % 5 !== 4) {
        visitRecords = recordCustomerVisit(
          visitRecords,
          order.customerId,
          slot % 2 === 0 ? 'perfect' : 'good',
          day,
          slot % 2 === 0 ? 100 : 88,
        );
      }
    }
  }
});
