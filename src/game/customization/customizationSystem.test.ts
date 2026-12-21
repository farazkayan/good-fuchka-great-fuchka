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
  CUSTOMIZATION_SCHEMA_VERSION,
  equipItemInDraft,
  getEquippedItemForTarget,
  getItemPresentationStatus,
  isDraftDirty,
  purchaseAndEquipCustomizationItem,
  renamePresetSlot,
  resetDraftToDefaults,
  resolveRenderedLayout,
  sanitizeCustomizationState,
  saveDraftToPresetSlot,
  setWindowGroupModeInDraft,
  unequipTargetInDraft,
} from './customizationManager';
import {
  canPlaceItemOnTarget,
  computeAnchorRenderDepth,
  COUNTER_SLAB_TOP_Y,
  CUSTOMER_ROUTE_CLEARANCE_RECT,
  findCustomizationTargetAtPoint,
  getAnchorById,
  isAnchorActiveInLayout,
  RESTAURANT_ANCHORS,
  resolveAnchorWorldPosition,
  WINDOW_BAY_ANCHOR_IDS,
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

describe('Task 017 — Restaurant Visual Rebuild & Customization System', () => {
  it('accounts for all 48 manifest assets (2 structural + 46 catalogue/atlas sources -> 77 selectable items)', () => {
    const referenced = getManifestReferencedAssetIds();
    assert.equal(MANIFEST_TOTAL_ASSETS, 48);
    assert.equal(
      referenced.length,
      48,
      `Expected all 48 manifest assets referenced, got ${referenced.length}`,
    );
    assert.equal(STRUCTURAL_RESTAURANT_ASSETS.length, 2);
    assert.equal(RESTAURANT_CATALOG.length, 77);

    // Every category has at least 1 discoverable item
    for (const cat of CUSTOMIZATION_CATEGORIES) {
      const items = getCatalogItemsForCategory(cat.id);
      assert.ok(
        items.length > 0,
        `Category ${cat.id} should contain items`,
      );
    }

    // Default bistro table & oak chair are cleanly separated runtime-cropped items
    const bistroTable = getCatalogItemById('furniture_bistro_default');
    const bistroChair = getCatalogItemById('furniture_bistro_chair_default');
    assert.equal(bistroTable?.runtimeCropPart, 'bistro_table');
    assert.equal(Boolean(bistroTable?.isCompoundSet), false);
    assert.equal(bistroChair?.runtimeCropPart, 'bistro_chair');
    assert.equal(bistroChair?.category, 'chairs');
    assert.equal(bistroChair?.isDefault, true);
    assert.equal(bistroChair?.price, 0);

    // All 4 window treatments define explicit mount styles
    const windowItems = getCatalogItemsForCategory('windows');
    assert.equal(windowItems.length, 4);
    for (const item of windowItems) {
      assert.ok(
        item.windowMountStyle === 'full_drapes' ||
          item.windowMountStyle === 'cafe_half' ||
          item.windowMountStyle === 'roman_blind',
        `Window treatment ${item.id} should declare a valid windowMountStyle`,
      );
    }

    // Atlas 01 border-touching hanging items receive safeTopPadPx > 0
    const miniChalk = getCatalogItemById('atlas_hanging_mini_chalkboard');
    const flowerBasket = getCatalogItemById('atlas_hanging_flower_basket');
    assert.ok(miniChalk?.atlasCell && miniChalk.atlasCell.safeTopPadPx > 0);
    assert.ok(flowerBasket?.atlasCell && flowerBasket.atlasCell.safeTopPadPx > 0);
  });

  it('gives new players a believable, already-furnished 3-table dining room with 6 independent oak chairs at zero cost', () => {
    const state = createInitialCustomizationState();
    const defaults = RESTAURANT_CATALOG.filter((i) => i.isDefault);
    assert.equal(defaults.length, 9);
    for (const def of defaults) {
      assert.equal(def.price, 0);
      assert.ok(state.ownedItemIds.includes(def.id));
    }

    const layout = state.savedLayout;
    assert.equal(layout.surfaces.wall, 'interior_wall_cream_plaster');
    assert.equal(layout.surfaces.floor, 'interior_floor_checkered_sage');
    assert.equal(layout.surfaces.counter, 'counter_slab_oak_default');

    // Three depth-staggered tables + 6 independent default oak chairs
    assert.equal(layout.anchors['table_left_bay'], 'furniture_bistro_default');
    assert.equal(layout.anchors['table_center_front'], 'furniture_bistro_default');
    assert.equal(layout.anchors['table_right_bay'], 'furniture_bistro_default');
    assert.equal(layout.anchors['chair_left_bay_l'], 'furniture_bistro_chair_default');
    assert.equal(layout.anchors['chair_left_bay_r'], 'furniture_bistro_chair_default');
    assert.equal(layout.anchors['chair_center_front_l'], 'furniture_bistro_chair_default');
    assert.equal(layout.anchors['chair_center_front_r'], 'furniture_bistro_chair_default');
    assert.equal(layout.anchors['chair_right_bay_l'], 'furniture_bistro_chair_default');
    assert.equal(layout.anchors['chair_right_bay_r'], 'furniture_bistro_chair_default');

    // Supporting room warmth
    assert.equal(layout.anchors['plant_right_corner'], 'plant_monstera_default');
    assert.equal(layout.anchors['rug_dining_center'], 'rug_jute_default');
    assert.equal(layout.anchors['wall_art_right_main'], 'wall_chalkboard_menu_default');
    assert.equal(layout.anchors['ceiling_light_left'], 'pendant_lamps_terracotta_default');
    assert.equal(layout.anchors['ceiling_light_center'], 'pendant_lamps_terracotta_default');
    assert.equal(layout.anchors['ceiling_light_right'], 'pendant_lamps_terracotta_default');

    // Linked 3-window group starts in linked_all mode
    assert.equal(layout.windowGroup.mode, 'linked_all');
    assert.equal(layout.windowGroup.linkedItemId, null);

    // Synchronized multi-instance records exist for every equipped anchor
    assert.ok(layout.instances && layout.instances.length >= 15);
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

  it('treats all 3 storefront windows as a single linked group by default (buy once -> applies to all 3 bays) with optional per-window override', () => {
    let state = createInitialCustomizationState();
    let draft = createDraftFromSaved(state);
    const groupTarget = { kind: 'window_group' as const };

    // Clicking any of the 3 storefront window bays resolves to the linked group in linked_all mode
    assert.deepEqual(
      findCustomizationTargetAtPoint(412, 238, draft.layout),
      groupTarget,
    );
    assert.deepEqual(
      findCustomizationTargetAtPoint(704, 238, draft.layout),
      groupTarget,
    );
    assert.deepEqual(
      findCustomizationTargetAtPoint(950, 238, draft.layout),
      groupTarget,
    );

    // Live preview on window_group renders across all 3 bays without mutating draft
    const previewed = applyPreviewToDraft(
      draft,
      groupTarget,
      'window_sage_linen_curtains',
    );
    const previewLayout = resolveRenderedLayout(previewed);
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      assert.equal(previewLayout.anchors[bayId], 'window_sage_linen_curtains');
      assert.equal(draft.layout.anchors[bayId], null);
    }

    // Buying sage curtains on window_group charges ONCE (৳64) and equips all 3 bays
    const bought = purchaseAndEquipCustomizationItem(
      200,
      state,
      draft,
      groupTarget,
      'window_sage_linen_curtains',
    );
    assert.equal(bought.ok, true);
    assert.equal(bought.spent, 64);
    assert.equal(bought.money, 136);
    state = bought.customization;
    draft = bought.draft;

    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      assert.equal(draft.layout.anchors[bayId], 'window_sage_linen_curtains');
    }
    assert.equal(
      getEquippedItemForTarget(draft.layout, groupTarget),
      'window_sage_linen_curtains',
    );
    assert.equal(
      getItemPresentationStatus(
        'window_sage_linen_curtains',
        groupTarget,
        state,
        draft,
      ),
      'equipped',
    );

    // Switching to per_window mode lets the player override 1 bay independently
    draft = setWindowGroupModeInDraft(draft, 'per_window');
    assert.deepEqual(
      findCustomizationTargetAtPoint(704, 238, draft.layout),
      { kind: 'anchor', anchorId: 'window_bay_center' },
    );
    const buyGingham = purchaseAndEquipCustomizationItem(
      bought.money,
      state,
      draft,
      { kind: 'anchor', anchorId: 'window_bay_center' },
      'window_terracotta_gingham_curtains',
    );
    assert.equal(buyGingham.ok, true);
    state = buyGingham.customization;
    draft = buyGingham.draft;
    assert.equal(draft.layout.anchors['window_bay_left'], 'window_sage_linen_curtains');
    assert.equal(
      draft.layout.anchors['window_bay_center'],
      'window_terracotta_gingham_curtains',
    );
    assert.equal(draft.layout.anchors['window_bay_right'], 'window_sage_linen_curtains');

    // Equipping gingham back on window_group syncs all 3 bays at zero extra cost
    draft = equipItemInDraft(
      state,
      draft,
      groupTarget,
      'window_terracotta_gingham_curtains',
    );
    assert.equal(draft.layout.windowGroup.mode, 'linked_all');
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      assert.equal(
        draft.layout.anchors[bayId],
        'window_terracotta_gingham_curtains',
      );
    }

    // Unequipping window_group clears all 3 bays cleanly
    draft = unequipTargetInDraft(draft, groupTarget);
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      assert.equal(draft.layout.anchors[bayId], null);
    }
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

  it('supports independent multi-table/chair replacement, tabletop parenting, depth sorting, and strict doorway clearance', () => {
    const baseLayout = createDefaultRestaurantLayout();

    // All 3 default tables + 6 independent oak chairs + 6 tabletop slots are active from the start
    assert.equal(isAnchorActiveInLayout('chair_left_bay_l', baseLayout), true);
    assert.equal(isAnchorActiveInLayout('chair_center_front_l', baseLayout), true);
    assert.equal(isAnchorActiveInLayout('chair_right_bay_r', baseLayout), true);
    assert.equal(isAnchorActiveInLayout('tabletop_left_l', baseLayout), true);
    assert.equal(isAnchorActiveInLayout('tabletop_center_l', baseLayout), true);
    assert.equal(isAnchorActiveInLayout('tabletop_right_r', baseLayout), true);

    // Removing the right table hides only its chairs & tabletops, leaving left & center intact
    const noRightTable = {
      ...baseLayout,
      anchors: {
        ...baseLayout.anchors,
        table_right_bay: null,
      },
    };
    assert.equal(isAnchorActiveInLayout('chair_right_bay_l', noRightTable), false);
    assert.equal(isAnchorActiveInLayout('tabletop_right_l', noRightTable), false);
    assert.equal(isAnchorActiveInLayout('chair_center_front_l', noRightTable), true);
    assert.equal(isAnchorActiveInLayout('tabletop_left_l', noRightTable), true);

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
      canPlaceItemOnTarget(
        'atlas_chai_cup_and_saucer',
        { kind: 'anchor', anchorId: 'tabletop_right_l' },
        noRightTable,
      ),
      false,
    );

    // Depth-staggered Y-sorting: center foreground table renders in front of back bay tables
    const leftDepth = computeAnchorRenderDepth(getAnchorById('table_left_bay')!);
    const centerDepth = computeAnchorRenderDepth(getAnchorById('table_center_front')!);
    const rightDepth = computeAnchorRenderDepth(getAnchorById('table_right_bay')!);
    assert.ok(centerDepth > leftDepth, 'Center foreground table should sort in front of left bay table');
    assert.ok(centerDepth > rightDepth, 'Center foreground table should sort in front of right bay table');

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

    // Foreground counter spans edge-to-edge (0..1280) and takes hit-test priority over items behind it
    assert.equal(COUNTER_SLAB_TOP_Y, 566);
    assert.deepEqual(
      findCustomizationTargetAtPoint(40, 620, baseLayout),
      { kind: 'surface', surface: 'counter' },
    );
    assert.deepEqual(
      findCustomizationTargetAtPoint(640, 620, baseLayout),
      { kind: 'surface', surface: 'counter' },
    );
    assert.deepEqual(
      findCustomizationTargetAtPoint(1240, 620, baseLayout),
      { kind: 'surface', surface: 'counter' },
    );

    // Direct hits on foreground table, flanking chair, and right corner plant
    assert.deepEqual(
      findCustomizationTargetAtPoint(706, 515, baseLayout),
      { kind: 'anchor', anchorId: 'table_center_front' },
    );
    assert.deepEqual(
      findCustomizationTargetAtPoint(1168, 480, baseLayout),
      { kind: 'anchor', anchorId: 'plant_right_corner' },
    );
  });

  it('supports three named layout presets (save, rename, overwrite, apply, owned-only fallback, zero currency cost)', () => {
    let state = createInitialCustomizationState();
    let draft = createDraftFromSaved(state);

    // Buy wall + garland + linked curtains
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

    const buy3 = purchaseAndEquipCustomizationItem(
      buy2.money,
      state,
      draft,
      { kind: 'window_group' },
      'window_sage_linen_curtains',
    );
    state = buy3.customization;
    draft = buy3.draft;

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

    // Apply slot 1 back -> restores Autumn Festival including all 3 linked windows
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
    assert.equal(
      applied.draft.layout.anchors['window_bay_left'],
      'window_sage_linen_curtains',
    );
    assert.equal(
      applied.draft.layout.anchors['window_bay_right'],
      'window_sage_linen_curtains',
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
            windowGroup: {
              mode: 'linked_all' as const,
              linkedItemId: 'window_sage_linen_curtains',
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

  it('migrates legacy v4 and v5 (schemaVersion 1 single-table) saves cleanly and idempotently to v6', () => {
    const storage = createMemoryStorage();
    // 1. Legacy v4 save with no customization field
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

    const migratedV4 = loadSavedProgress(storage);
    assert.equal(migratedV4.version, SAVE_SCHEMA_VERSION);
    assert.equal(migratedV4.dayNumber, 6);
    assert.equal(migratedV4.money, 214.5);
    assert.equal(
      migratedV4.restaurantCustomization!.schemaVersion,
      CUSTOMIZATION_SCHEMA_VERSION,
    );
    assert.equal(
      migratedV4.restaurantCustomization!.savedLayout.anchors['table_center_front'],
      'furniture_bistro_default',
    );
    assert.equal(
      migratedV4.restaurantCustomization!.savedLayout.anchors['table_left_bay'],
      'furniture_bistro_default',
    );

    // 2. Legacy v5 save (customization schemaVersion 1 with old dining_center_set & custom table/wall)
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        version: 5,
        dayNumber: 9,
        money: 320,
        customerHappiness: 95,
        totalOrdersCompleted: 41,
        customerRecords: {},
        unlocks: ['classic_fuchka'],
        settings: { soundEnabled: true },
        pendingNextDay: false,
        restaurantCustomization: {
          schemaVersion: 1,
          ownedItemIds: [
            'interior_wall_cream_plaster',
            'interior_wall_apricot_limewash',
            'interior_floor_checkered_sage',
            'counter_slab_oak_default',
            'furniture_bistro_default',
            'furniture_round_marble_table',
            'window_sage_linen_curtains',
            'plant_monstera_default',
            'rug_jute_default',
            'wall_chalkboard_menu_default',
            'pendant_lamps_terracotta_default',
          ],
          savedLayout: {
            surfaces: {
              wall: 'interior_wall_apricot_limewash',
              floor: 'interior_floor_checkered_sage',
              counter: 'counter_slab_oak_default',
            },
            anchors: {
              dining_center_set: 'furniture_round_marble_table',
              window_bay_center: 'window_sage_linen_curtains',
              plant_right_corner: 'plant_monstera_default',
              rug_dining_center: 'rug_jute_default',
              wall_art_right_main: 'wall_chalkboard_menu_default',
            },
          },
          presets: [
            { slotIndex: 0, name: 'My First Cafe', layout: null, updatedAt: null },
            { slotIndex: 1, name: 'Preset 2', layout: null, updatedAt: null },
            { slotIndex: 2, name: 'Preset 3', layout: null, updatedAt: null },
          ],
          activePresetSlot: 0,
        },
      }),
    );

    const migratedV5 = loadSavedProgress(storage);
    assert.equal(migratedV5.version, SAVE_SCHEMA_VERSION);
    assert.equal(migratedV5.money, 320);
    const cust = migratedV5.restaurantCustomization!;
    assert.equal(cust.schemaVersion, CUSTOMIZATION_SCHEMA_VERSION);
    // Custom surface & custom center table preserved via v1->v2 anchor mapping
    assert.equal(cust.savedLayout.surfaces.wall, 'interior_wall_apricot_limewash');
    assert.equal(
      cust.savedLayout.anchors['table_center_front'],
      'furniture_round_marble_table',
    );
    // Side dining bays upgraded cleanly to furnished default room without losing custom items
    assert.equal(
      cust.savedLayout.anchors['table_left_bay'],
      'furniture_bistro_default',
    );
    assert.equal(
      cust.savedLayout.anchors['table_right_bay'],
      'furniture_bistro_default',
    );
    assert.equal(
      cust.savedLayout.anchors['chair_center_front_l'],
      'furniture_bistro_chair_default',
    );
    // Single-window v1 curtain stays preserved in per_window mode
    assert.equal(
      cust.savedLayout.anchors['window_bay_center'],
      'window_sage_linen_curtains',
    );
    assert.equal(cust.savedLayout.windowGroup.mode, 'per_window');
    // Preset name preserved
    assert.equal(cust.presets[0].name, 'My First Cafe');

    // Idempotency check
    const twice = sanitizeCustomizationState(cust);
    assert.deepEqual(twice, cust);

    // Purchase, commit, save to storage, reload
    const draft = createDraftFromSaved(cust);
    const bought = purchaseAndEquipCustomizationItem(
      migratedV5.money,
      cust,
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
        ...migratedV5,
        money: bought.money,
        restaurantCustomization: withPreset.customization,
      },
      storage,
    );

    const reloaded = loadSavedProgress(storage);
    assert.equal(reloaded.money, 236);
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
