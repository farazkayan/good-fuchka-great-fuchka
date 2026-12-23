import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultRestaurantLayout } from '../customization/customizationManager';
import {
  getAllExteriorBackdropUrls,
  resolveExteriorBackdrop,
} from '../customization/exteriorResolver';
import { getCatalogItemsForCategory } from '../customization/restaurantCatalog';
import { MATERIAL_BY_ID } from '../../prototype/restaurant3d/materialCatalog';
import {
  buildProduction3DSnapshot,
  computeThreeStageViewport,
  resolveCounterMaterialId,
  resolveFloorMaterialId,
  resolveProductionPixelRatio,
  resolveWallMaterialId,
  resolveWoodThemeForLegacyInterior,
  shouldShowReadinessCover,
  transitionRendererStatus,
} from './productionStateAdapter';

test('all production catalog wall, floor, and counter finishes exist in Three.js MaterialCatalog', () => {
  const walls = getCatalogItemsForCategory('walls');
  const floors = getCatalogItemsForCategory('flooring');
  const counters = getCatalogItemsForCategory('counter');

  assert.equal(walls.length, 5);
  assert.equal(floors.length, 5);
  assert.equal(counters.length, 5);

  for (const w of walls) {
    assert.ok(MATERIAL_BY_ID.has(w.id), `Missing 3D material definition for wall ${w.id}`);
    assert.equal(resolveWallMaterialId(w.id), w.id);
  }
  for (const f of floors) {
    assert.ok(MATERIAL_BY_ID.has(f.id), `Missing 3D material definition for floor ${f.id}`);
    assert.equal(resolveFloorMaterialId(f.id), f.id);
  }
  for (const c of counters) {
    assert.ok(MATERIAL_BY_ID.has(c.id), `Missing 3D material definition for counter ${c.id}`);
    assert.equal(resolveCounterMaterialId(c.id), c.id);
  }

  // Unknown material IDs safely fall back to catalog defaults
  assert.equal(resolveWallMaterialId('unknown_wall'), 'interior_wall_cream_plaster');
  assert.equal(resolveFloorMaterialId('unknown_floor'), 'interior_floor_checkered_sage');
  assert.equal(resolveCounterMaterialId('unknown_counter'), 'counter_slab_oak_default');
});

test('buildProduction3DSnapshot maps default furnished layout and all 16 exterior plates cleanly', () => {
  const layout = createDefaultRestaurantLayout();
  const exterior = resolveExteriorBackdrop(1, 720, false);
  const snap = buildProduction3DSnapshot(layout, exterior, 'default');

  assert.equal(snap.wallMaterialId, 'interior_wall_cream_plaster');
  assert.equal(snap.floorMaterialId, 'interior_floor_checkered_sage');
  assert.equal(snap.counterMaterialId, 'counter_slab_oak_default');
  assert.equal(snap.woodThemeId, 'aged_oak');
  assert.equal(snap.timeOfDay, 'midday');
  assert.equal(snap.exteriorUrl, exterior.publicUrl);

  // Default layout equips 3 tables, 6 chairs, 3 pendants, 1 rug, 1 right corner plant, 1 chalkboard
  const byCategory = new Map<string, number>();
  for (const p of snap.anchorProps) {
    byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + 1);
  }
  assert.equal(byCategory.get('tables'), 3);
  assert.equal(byCategory.get('chairs'), 6);
  assert.equal(byCategory.get('ceiling_lights'), 3);
  assert.equal(byCategory.get('floor_decor'), 1);
  assert.equal(byCategory.get('plants'), 1);
  assert.equal(byCategory.get('wall_decor'), 1);

  // All 16 season x time-of-day plates resolve deterministically (7 days per season)
  const seenUrls = new Set<string>();
  const sampleDays = [1, 8, 15, 22]; // spring, summer, autumn, winter
  const sampleClocks = [720, 990, 1140, 1230]; // midday, golden_hour, blue_hour, night
  for (const day of sampleDays) {
    for (const clock of sampleClocks) {
      const ext = resolveExteriorBackdrop(day, clock, false);
      const s = buildProduction3DSnapshot(layout, ext);
      seenUrls.add(s.exteriorUrl);
    }
  }
  assert.equal(seenUrls.size, getAllExteriorBackdropUrls().length);
});

test('buildProduction3DSnapshot supports both linked_all and per_window curtain modes', () => {
  const base = createDefaultRestaurantLayout();
  const exterior = resolveExteriorBackdrop(1, 990, false);

  const linkedLayout = {
    ...base,
    windowGroup: {
      mode: 'linked_all' as const,
      linkedItemId: 'window_sage_linen_curtains',
    },
  };
  const linkedSnap = buildProduction3DSnapshot(linkedLayout, exterior);
  assert.equal(linkedSnap.curtains.length, 3);
  for (const c of linkedSnap.curtains) {
    assert.equal(c.itemId, 'window_sage_linen_curtains');
    assert.equal(c.mountStyle, 'full_drapes');
    assert.ok(c.assetUrl?.includes('window_sage_linen_curtains.png'));
  }

  const perBayLayout = {
    ...base,
    windowGroup: {
      mode: 'per_window' as const,
      linkedItemId: null,
    },
    anchors: {
      ...base.anchors,
      window_bay_left: 'window_lace_cafe_curtains',
      window_bay_center: null,
      window_bay_right: 'window_bamboo_roman_blind',
    },
  };
  const perBaySnap = buildProduction3DSnapshot(perBayLayout, exterior);
  assert.equal(perBaySnap.curtains[0]?.mountStyle, 'cafe_half');
  assert.equal(perBaySnap.curtains[1]?.mountStyle, 'none');
  assert.equal(perBaySnap.curtains[2]?.mountStyle, 'roman_blind');
});

test('computeThreeStageViewport aligns Three.js layer pixel-accurately and culls when fully in PrepView', () => {
  const stage = { left: 0, top: 56, width: 1280, height: 460 };
  const canvas = { left: 230, top: 56, width: 820, height: 460 };

  // Counter view (scrollX = 0)
  const atCounter = computeThreeStageViewport(canvas, stage, 0, 1280);
  assert.equal(atCounter.leftPx, 230);
  assert.equal(atCounter.topPx, 0);
  assert.equal(atCounter.widthPx, 820);
  assert.equal(atCounter.heightPx, 460);
  assert.equal(atCounter.canvasTranslateXPx, 0);
  assert.equal(atCounter.visibleInViewport, true);

  // Mid-slide transition (scrollX = 640)
  const midSlide = computeThreeStageViewport(canvas, stage, 640, 1280);
  assert.equal(midSlide.canvasTranslateXPx, -410);
  assert.equal(midSlide.visibleInViewport, true);

  // Fully inside PrepView (scrollX = 1280) -> Three.js paused/offscreen!
  const atPrep = computeThreeStageViewport(canvas, stage, 1280, 1280);
  assert.equal(atPrep.canvasTranslateXPx, -820);
  assert.equal(atPrep.visibleInViewport, false);
});

test('atomic readiness state machine and DPR capping behave deterministically', () => {
  let status = transitionRendererStatus('uninitialized', 'start_init');
  assert.equal(status, 'initializing');
  assert.equal(shouldShowReadinessCover(status), true);

  status = transitionRendererStatus(status, 'init_success');
  assert.equal(status, 'ready');
  assert.equal(shouldShowReadinessCover(status), false);

  const failed = transitionRendererStatus('initializing', 'init_fail');
  assert.equal(failed, 'fallback_2d');
  assert.equal(shouldShowReadinessCover(failed), false);

  const disposed = transitionRendererStatus('ready', 'dispose');
  assert.equal(disposed, 'disposed');
  assert.equal(transitionRendererStatus(disposed, 'init_success'), 'disposed');

  // Software WebGL always caps DPR at 1; desktop caps at 2; compact mobile caps at 1.75
  assert.equal(resolveProductionPixelRatio(3, true, 1280), 1);
  assert.equal(resolveProductionPixelRatio(3, false, 1280), 2);
  assert.equal(resolveProductionPixelRatio(3, false, 390), 1.75);

  // Legacy interior theme mapping
  assert.equal(resolveWoodThemeForLegacyInterior('default'), 'aged_oak');
  assert.equal(resolveWoodThemeForLegacyInterior('vintage_bistro'), 'dark_walnut');
  assert.equal(resolveWoodThemeForLegacyInterior('jamdani_wall'), 'carved_heritage');
});
