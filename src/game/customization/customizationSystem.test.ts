import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyPresetSlotToDraft,
  applyPreviewToDraft,
  clearPreviewFromDraft,
  commitDraftToSavedLayout,
  createDefaultRestaurantLayout,
  createDraftFromSaved,
  createInitialCustomizationState,
  equipItemInDraft,
  getItemPresentationStatus,
  isDraftDirty,
  purchaseAndEquipCustomizationItem,
  renamePresetSlot,
  resetDraftToDefaults,
  resolveRenderedLayout,
  sanitizeCustomizationState,
  saveDraftToPresetSlot,
  unequipTargetInDraft,
} from './customizationManager';
import {
  canPlaceItemOnTarget,
  CUSTOMER_ROUTE_CLEARANCE_RECT,
  findCustomizationTargetAtPoint,
  isAnchorActiveInLayout,
  RESTAURANT_ANCHORS,
  resolveAnchorWorldPosition,
} from './restaurantAnchors';
import {
  CUSTOMIZATION_CATEGORIES,
  getCatalogItemById,
  getCatalogItemsForCategory,
  getManifestReferencedAssetIds,
  MANIFEST_TOTAL_ASSETS,
  RESTAURANT_CATALOG,
  STRUCTURAL_RESTAURANT_ASSETS,
} from './restaurantCatalog';
import {
  getAllExteriorBackdropUrls,
  resolveExteriorBackdrop,
} from './exteriorResolver';
import {
  loadSavedProgress,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';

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

describe('Task 017 — Restaurant Customization System', () => {
  it('accounts for all 48 manifest assets (2 structural + 46 catalogue/atlas sources -> 76 selectable items)', () => {
    const referenced = getManifestReferencedAssetIds();
    assert.equal(MANIFEST_TOTAL_ASSETS, 48);
    assert.equal(
      referenced.length,
      48,
      `Expected all 48 manifest assets referenced, got ${referenced.length}`,
    );
    assert.equal(STRUCTURAL_RESTAURANT_ASSETS.length, 2);
    assert.equal(RESTAURANT_CATALOG.length, 76);

    // Every category has at least 1 discoverable item
    for (const cat of CUSTOMIZATION_CATEGORIES) {
      const items = getCatalogItemsForCategory(cat.id);
      assert.ok(
        items.length > 0,
        `Category ${cat.id} should contain items`,
      );
    }

    // Atlas 01 border-touching hanging items receive safeTopPadPx > 0
    const miniChalk = getCatalogItemById('atlas_hanging_mini_chalkboard');
    const flowerBasket = getCatalogItemById('atlas_hanging_flower_basket');
    assert.ok(miniChalk?.atlasCell && miniChalk.atlasCell.safeTopPadPx > 0);
    assert.ok(flowerBasket?.atlasCell && flowerBasket.atlasCell.safeTopPadPx > 0);
  });

  it('gives new players all default items owned & equipped at zero cost', () => {
    const state = createInitialCustomizationState();
    const defaults = RESTAURANT_CATALOG.filter((i) => i.isDefault);
    assert.equal(defaults.length, 8);
    for (const def of defaults) {
      assert.equal(def.price, 0);
      assert.ok(state.ownedItemIds.includes(def.id));
    }
    assert.equal(state.savedLayout.surfaces.wall, 'interior_wall_cream_plaster');
    assert.equal(state.savedLayout.surfaces.floor, 'interior_floor_checkered_sage');
    assert.equal(state.savedLayout.surfaces.counter, 'counter_slab_oak_default');
    assert.equal(
      state.savedLayout.anchors['dining_center_set'],
      'furniture_bistro_default',
    );
    assert.equal(
      state.savedLayout.anchors['plant_right_corner'],
      'plant_monstera_default',
    );
    assert.equal(
      state.savedLayout.anchors['rug_dining_center'],
      'rug_jute_default',
    );
    assert.equal(
      state.savedLayout.anchors['wall_art_right_main'],
      'wall_chalkboard_menu_default',
    );
  });

  it('isolates temporary preview from money, ownership, and saved layout', () => {
    const state = createInitialCustomizationState();
    const draft = createDraftFromSaved(state);
    const target = { kind: 'surface' as const, surface: 'wall' as const };

    const previewed = applyPreviewToDraft(
      draft,
      target,
      'interior_wall_sage_botanical',
    );
    assert.equal(
      resolveRenderedLayout(previewed).surfaces.wall,
      'interior_wall_sage_botanical',
    );
    assert.equal(
      getItemPresentationStatus(
        'interior_wall_sage_botanical',
        target,
        state,
        previewed,
      ),
      'previewing',
    );
    // Draft layout & saved layout are NOT mutated by preview
    assert.equal(previewed.layout.surfaces.wall, 'interior_wall_cream_plaster');
    assert.equal(state.savedLayout.surfaces.wall, 'interior_wall_cream_plaster');
    assert.equal(isDraftDirty(state, previewed), false);
    assert.ok(!state.ownedItemIds.includes('interior_wall_sage_botanical'));

    const reverted = clearPreviewFromDraft(previewed);
    assert.equal(
      resolveRenderedLayout(reverted).surfaces.wall,
      'interior_wall_cream_plaster',
    );
  });

  it('enforces atomic Taka purchase, insufficient funds check, duplicate-buy guard, and ownership retention on discard', () => {
    const state = createInitialCustomizationState();
    const draft = createDraftFromSaved(state);
    const wallTarget = { kind: 'surface' as const, surface: 'wall' as const };

    // 1. Insufficient funds -> changes nothing
    const poorRes = purchaseAndEquipCustomizationItem(
      20,
      state,
      draft,
      wallTarget,
      'interior_wall_apricot_limewash',
    );
    assert.equal(poorRes.ok, false);
    assert.equal(poorRes.reason, 'insufficient_funds');
    assert.equal(poorRes.money, 20);
    assert.equal(poorRes.spent, 0);
    assert.ok(
      !poorRes.customization.ownedItemIds.includes(
        'interior_wall_apricot_limewash',
      ),
    );

    // 2. Affordable Buy & Equip -> deducts once, grants ownership, equips in draft
    const buyRes = purchaseAndEquipCustomizationItem(
      150,
      state,
      draft,
      wallTarget,
      'interior_wall_apricot_limewash',
    );
    assert.equal(buyRes.ok, true);
    assert.equal(buyRes.spent, 64);
    assert.equal(buyRes.money, 86);
    assert.ok(
      buyRes.customization.ownedItemIds.includes(
        'interior_wall_apricot_limewash',
      ),
    );
    assert.equal(
      buyRes.draft.layout.surfaces.wall,
      'interior_wall_apricot_limewash',
    );
    // Saved layout still holds previous finish until committed
    assert.equal(
      buyRes.customization.savedLayout.surfaces.wall,
      'interior_wall_cream_plaster',
    );
    assert.equal(isDraftDirty(buyRes.customization, buyRes.draft), true);

    // 3. Rapid double-click -> blocked with zero additional charge
    const dupRes = purchaseAndEquipCustomizationItem(
      buyRes.money,
      buyRes.customization,
      buyRes.draft,
      wallTarget,
      'interior_wall_apricot_limewash',
    );
    assert.equal(dupRes.ok, false);
    assert.equal(dupRes.reason, 'already_owned');
    assert.equal(dupRes.money, 86);
    assert.equal(dupRes.spent, 0);

    // 4. Discard unsaved draft -> layout reverts, ownership & spent money remain intact
    const discardedDraft = createDraftFromSaved(buyRes.customization);
    assert.equal(
      discardedDraft.layout.surfaces.wall,
      'interior_wall_cream_plaster',
    );
    assert.ok(
      buyRes.customization.ownedItemIds.includes(
        'interior_wall_apricot_limewash',
      ),
    );
    assert.equal(
      getItemPresentationStatus(
        'interior_wall_apricot_limewash',
        wallTarget,
        buyRes.customization,
        discardedDraft,
      ),
      'owned',
    );

    // 5. Re-equipping owned item costs nothing
    const reEquipped = equipItemInDraft(
      buyRes.customization,
      discardedDraft,
      wallTarget,
      'interior_wall_apricot_limewash',
    );
    assert.equal(
      reEquipped.layout.surfaces.wall,
      'interior_wall_apricot_limewash',
    );
  });

  it('enforces anchor compatibility, compound bistro set chair rules, tabletop parenting, and gameplay clearance', () => {
    const baseLayout = createDefaultRestaurantLayout();

    // Compound bistro set on center table hides individual flanking chairs, while tabletop mounts stay active
    assert.equal(isAnchorActiveInLayout('chair_center_left', baseLayout), false);
    assert.equal(isAnchorActiveInLayout('chair_center_right', baseLayout), false);
    assert.equal(isAnchorActiveInLayout('tabletop_center_left', baseLayout), true);
    // Right table is empty by default -> its tabletop & chairs are inactive
    assert.equal(isAnchorActiveInLayout('tabletop_right_left', baseLayout), false);
    assert.equal(isAnchorActiveInLayout('chair_right_left', baseLayout), false);

    // Swapping center table to an individual table unlocks its independent chair anchors
    const customTableLayout = {
      ...baseLayout,
      anchors: {
        ...baseLayout.anchors,
        dining_center_set: 'furniture_round_marble_table',
      },
    };
    assert.equal(
      isAnchorActiveInLayout('chair_center_left', customTableLayout),
      true,
    );
    assert.equal(
      isAnchorActiveInLayout('chair_center_right', customTableLayout),
      true,
    );

    // Incompatible placements are rejected
    assert.equal(
      canPlaceItemOnTarget('plant_kentia_palm', {
        kind: 'anchor',
        anchorId: 'ceiling_light_center',
      }),
      false,
    );
    assert.equal(
      canPlaceItemOnTarget('interior_wall_apricot_limewash', {
        kind: 'surface',
        surface: 'floor',
      }),
      false,
    );
    assert.equal(
      canPlaceItemOnTarget('atlas_chai_cup_and_saucer', {
        kind: 'anchor',
        anchorId: 'tabletop_right_left',
      }, baseLayout),
      false,
    );

    // Gameplay clearance check: no floor furniture/plant/rug anchor sits inside customer doorway route
    const floorCats = new Set(['tables', 'chairs', 'benches', 'plants', 'floor_decor']);
    for (const anchor of RESTAURANT_ANCHORS) {
      if (!floorCats.has(anchor.category)) continue;
      const pos = resolveAnchorWorldPosition(anchor);
      const inRoute =
        pos.x >= CUSTOMER_ROUTE_CLEARANCE_RECT.x &&
        pos.x <=
          CUSTOMER_ROUTE_CLEARANCE_RECT.x + CUSTOMER_ROUTE_CLEARANCE_RECT.width &&
        pos.y >= CUSTOMER_ROUTE_CLEARANCE_RECT.y &&
        pos.y <=
          CUSTOMER_ROUTE_CLEARANCE_RECT.y + CUSTOMER_ROUTE_CLEARANCE_RECT.height;
      assert.equal(
        inRoute,
        false,
        `Anchor ${anchor.id} (${pos.x},${pos.y}) overlaps protected customer route`,
      );
    }

    // Contextual hit testing resolves counter, floor, walls, and objects properly
    assert.deepEqual(
      findCustomizationTargetAtPoint(640, 610, baseLayout),
      { kind: 'surface', surface: 'counter' },
    );
    assert.deepEqual(
      findCustomizationTargetAtPoint(1168, 470, baseLayout),
      { kind: 'anchor', anchorId: 'plant_right_corner' },
    );
    assert.deepEqual(
      findCustomizationTargetAtPoint(723, 240, baseLayout),
      { kind: 'anchor', anchorId: 'window_bay_center' },
    );
  });

  it('supports three named layout presets (save, rename, overwrite, apply, owned-only fallback, zero currency cost)', () => {
    let state = createInitialCustomizationState();
    let draft = createDraftFromSaved(state);

    // Buy wall + floor + garland
    const buy1 = purchaseAndEquipCustomizationItem(
      500,
      state,
      draft,
      { kind: 'surface', surface: 'wall' },
      'interior_wall_terracotta_floral',
    );
    state = buy1.customization;
    draft = buy1.draft;

    const buy2 = purchaseAndEquipCustomizationItem(
      buy1.money,
      state,
      draft,
      { kind: 'anchor', anchorId: 'seasonal_bay_center' },
      'deco_autumn_wheat_foliage_garland',
    );
    state = buy2.customization;
    draft = buy2.draft;

    // Save into slot 1 ("Autumn Festival")
    const savedPreset = saveDraftToPresetSlot(
      state,
      draft,
      1,
      'Autumn Festival',
      '2026-12-20T00:00:00Z',
    );
    state = savedPreset.customization;
    draft = savedPreset.draft;
    assert.equal(state.presets[1].name, 'Autumn Festival');
    assert.equal(state.activePresetSlot, 1);

    // Rename slot 2 & save reset default into slot 2
    state = renamePresetSlot(state, 2, 'Minimalist Morning');
    const resetDraft = unequipTargetInDraft(
      resetDraftToDefaults(draft),
      { kind: 'anchor', anchorId: 'rug_dining_center' },
    );
    const savedSlot2 = saveDraftToPresetSlot(
      state,
      resetDraft,
      2,
      'Minimalist Morning',
    );
    state = savedSlot2.customization;
    draft = savedSlot2.draft;

    // Apply slot 1 back -> restores Autumn Festival
    const applied = applyPresetSlotToDraft(state, draft, 1);
    assert.equal(applied.ok, true);
    assert.equal(applied.fallbackCount, 0);
    assert.equal(
      applied.draft.layout.surfaces.wall,
      'interior_wall_terracotta_floral',
    );
    assert.equal(
      applied.draft.layout.anchors['seasonal_bay_center'],
      'deco_autumn_wheat_foliage_garland',
    );

    // Corrupt a preset item to an unowned/unknown ID -> falls back safely without crash
    const corruptedState = {
      ...state,
      presets: [
        state.presets[0],
        {
          ...state.presets[1],
          layout: {
            surfaces: {
              wall: 'unknown_wall_id',
              floor: 'interior_floor_blue_encaustic', // unowned!
              counter: 'counter_slab_oak_default',
            },
            anchors: {
              ...state.presets[1].layout!.anchors,
              plant_right_corner: 'missing_plant_999',
            },
          },
        },
        state.presets[2],
      ] as typeof state.presets,
    };
    const fallbackRes = applyPresetSlotToDraft(corruptedState, draft, 1);
    assert.equal(fallbackRes.ok, true);
    assert.equal(fallbackRes.fallbackCount, 3);
    assert.equal(
      fallbackRes.draft.layout.surfaces.wall,
      'interior_wall_cream_plaster',
    );
    assert.equal(
      fallbackRes.draft.layout.surfaces.floor,
      'interior_floor_checkered_sage',
    );
    assert.equal(
      fallbackRes.draft.layout.anchors['plant_right_corner'],
      'plant_monstera_default',
    );
  });

  it('migrates legacy v4 saves cleanly and persists committed customization & presets across reloads (idempotent)', () => {
    const storage = createMemoryStorage();
    // Write a legacy v4 save with zero restaurantCustomization field
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        version: 4,
        dayNumber: 6,
        money: 214.5,
        customerHappiness: 93,
        totalOrdersCompleted: 24,
        customerRecords: {},
        unlocks: ['classic_fuchka'],
        settings: { soundEnabled: true },
        pendingNextDay: false,
      }),
    );

    const migrated = loadSavedProgress(storage);
    assert.equal(migrated.version, SAVE_SCHEMA_VERSION);
    assert.equal(migrated.dayNumber, 6);
    assert.equal(migrated.money, 214.5);
    assert.ok(migrated.restaurantCustomization);
    assert.equal(
      migrated.restaurantCustomization!.savedLayout.surfaces.wall,
      'interior_wall_cream_plaster',
    );

    // Idempotency check
    const twice = sanitizeCustomizationState(migrated.restaurantCustomization);
    assert.deepEqual(twice, migrated.restaurantCustomization);

    // Purchase, commit, save to storage, reload
    const draft = createDraftFromSaved(migrated.restaurantCustomization!);
    const bought = purchaseAndEquipCustomizationItem(
      migrated.money,
      migrated.restaurantCustomization!,
      draft,
      { kind: 'surface', surface: 'counter' },
      'counter_finish_forest_green',
    );
    const committed = commitDraftToSavedLayout(bought.customization, bought.draft);
    const withPreset = saveDraftToPresetSlot(
      committed.customization,
      committed.draft,
      1,
      'Emerald Counter',
    );

    saveGameProgress(
      {
        ...migrated,
        money: bought.money,
        restaurantCustomization: withPreset.customization,
      },
      storage,
    );

    const reloaded = loadSavedProgress(storage);
    assert.equal(reloaded.money, 130.5);
    assert.equal(
      reloaded.restaurantCustomization!.savedLayout.surfaces.counter,
      'counter_finish_forest_green',
    );
    assert.ok(
      reloaded.restaurantCustomization!.ownedItemIds.includes(
        'counter_finish_forest_green',
      ),
    );
    assert.equal(
      reloaded.restaurantCustomization!.presets[1].name,
      'Emerald Counter',
    );
  });

  it('resolves all 16 Maple Row exterior backgrounds across 4 seasons x 4 times of day', () => {
    const allUrls = getAllExteriorBackdropUrls();
    assert.equal(allUrls.length, 16);
    assert.equal(new Set(allUrls).size, 16);

    const springMidday = resolveExteriorBackdrop(1, 720, false);
    assert.equal(springMidday.season, 'spring');
    assert.equal(springMidday.timeOfDay, 'midday');

    const summerGolden = resolveExteriorBackdrop(8, 1020, false);
    assert.equal(summerGolden.season, 'summer');
    assert.equal(summerGolden.timeOfDay, 'golden_hour');

    const autumnBlue = resolveExteriorBackdrop(15, 1140, false);
    assert.equal(autumnBlue.season, 'autumn');
    assert.equal(autumnBlue.timeOfDay, 'blue_hour');

    const winterNight = resolveExteriorBackdrop(22, 1240, true);
    assert.equal(winterNight.season, 'winter');
    assert.equal(winterNight.timeOfDay, 'night');
  });
});
