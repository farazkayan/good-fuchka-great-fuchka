import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREP_TABLE_BOUNDS,
  computePrepGridPlacements,
  getIngredientZone,
} from './prepGridLayout';
import {
  createOrderTicketState,
  setOrderTicketExpanded,
  summarizeOrderTicketProgress,
  syncOrderTicketForOrder,
  toggleOrderTicketExpanded,
} from './orderTicketState';
import {
  buildPreviewPlateForRecipe,
  getRecipeBookDetailSpec,
} from './recipeBookData';
import { FUCHKA_RECIPE_CATALOG } from './recipeCatalog';
import { canServePlate, getPlateDishType } from './prepState';

function assertNoOverlap(
  placements: ReturnType<typeof computePrepGridPlacements>,
): void {
  for (let i = 0; i < placements.length; i += 1) {
    const a = placements[i]!;
    assert.ok(
      a.localX - a.width / 2 >= PREP_TABLE_BOUNDS.tableX,
      `${a.id} left edge inside kitchen counter bounds`,
    );
    assert.ok(
      a.localX + a.width / 2 <=
        PREP_TABLE_BOUNDS.tableX + PREP_TABLE_BOUNDS.tableW,
      `${a.id} right edge inside kitchen counter bounds`,
    );
    assert.ok(
      a.localY - a.height / 2 >= PREP_TABLE_BOUNDS.tableY,
      `${a.id} top edge clears the top HUD`,
    );
    assert.ok(
      a.localY + a.height / 2 <= PREP_TABLE_BOUNDS.binAreaBottomY,
      `${a.id} bottom edge stays above the open wooden preparation workspace`,
    );

    for (let j = i + 1; j < placements.length; j += 1) {
      const b = placements[j]!;
      const overlapX =
        Math.abs(a.localX - b.localX) < (a.width + b.width) / 2;
      const overlapY =
        Math.abs(a.localY - b.localY) < (a.height + b.height) / 2;
      assert.equal(
        overlapX && overlapY,
        false,
        `Containers ${a.id} and ${b.id} must never overlap`,
      );
    }
  }
}

test('computePrepGridPlacements lays out Day 1 starter Classic vessels in distinct zones without overlap', () => {
  const starter = [
    'shells',
    'aloo_chola',
    'onion',
    'cilantro',
    'chili',
    'tamarind_tok',
  ];
  const placements = computePrepGridPlacements('classic_fuchka', starter);
  assert.equal(placements.length, 6);
  assert.deepEqual(
    placements.map((p) => p.id),
    ['shells', 'aloo_chola', 'onion', 'cilantro', 'chili', 'tamarind_tok'],
  );
  assert.ok(
    placements.every((p) => p.shelfTier === 'counter_ledge'),
    'Day 1 starter vessels sit on the main back-of-counter ledge',
  );
  assertNoOverlap(placements);

  // Zone A shells basket is the largest, most prominent container; Zone C Tamarind Tok is second
  const byId = new Map(placements.map((p) => [p.id, p]));
  const shellsArea = byId.get('shells')!.width * byId.get('shells')!.height;
  const tokArea =
    byId.get('tamarind_tok')!.width * byId.get('tamarind_tok')!.height;
  const solidArea =
    byId.get('aloo_chola')!.width * byId.get('aloo_chola')!.height;
  assert.ok(
    shellsArea > tokArea && tokArea > solidArea,
    'Shells basket is largest hero station, followed by prominent Tamarind Tok pot',
  );

  // Open wooden prep workspace occupies at least 60% of usable kitchen height (y = 74..620)
  const usableKitchenH = 620 - 74;
  const openWorkspaceH = 620 - PREP_TABLE_BOUNDS.binAreaBottomY;
  assert.ok(
    openWorkspaceH / usableKitchenH >= 0.6,
    `Expected >=60% open workspace height, got ${((openWorkspaceH / usableKitchenH) * 100).toFixed(1)}%`,
  );
});

test('computePrepGridPlacements organizes all 14 Classic vessels across the 4 culinary zones with stable unlock positions', () => {
  const day1 = computePrepGridPlacements('classic_fuchka', [
    'shells',
    'aloo_chola',
    'onion',
    'cilantro',
    'chili',
    'tamarind_tok',
  ]);
  const midGame = computePrepGridPlacements('classic_fuchka', [
    'shells',
    'aloo_chola',
    'onion',
    'cilantro',
    'chili',
    'tamarind_tok',
    'bhaja_masala',
    'boiled_egg',
    'lime',
  ]);
  const fullClassic = computePrepGridPlacements('classic_fuchka', [
    'shells',
    'aloo_chola',
    'onion',
    'cilantro',
    'chili',
    'tamarind_tok',
    'bhaja_masala',
    'black_salt',
    'mustard_oil',
    'boiled_egg',
    'naga_chili',
    'lime',
    'fresh_mint',
    'khejur_gur',
  ]);

  assert.equal(fullClassic.length, 14);
  assertNoOverlap(midGame);
  assertNoOverlap(fullClassic);

  // Verify exact 4-zone culinary grouping
  assert.equal(getIngredientZone('shells'), 'shells_station');
  for (const id of ['aloo_chola', 'onion', 'cilantro', 'chili', 'boiled_egg'] as const) {
    assert.equal(getIngredientZone(id), 'solids_garnishes');
  }
  for (const id of ['tamarind_tok', 'mustard_oil', 'lime', 'fresh_mint', 'khejur_gur'] as const) {
    assert.equal(getIngredientZone(id), 'tok_liquids');
  }
  for (const id of ['bhaja_masala', 'black_salt', 'naga_chili'] as const) {
    assert.equal(getIngredientZone(id), 'spices_seasonings');
  }

  // Zones are spatially separated left-to-right on the counter ledge (A < B < C)
  const zoneA = fullClassic.filter((p) => p.zone === 'shells_station');
  const zoneB = fullClassic.filter((p) => p.zone === 'solids_garnishes');
  const zoneC = fullClassic.filter((p) => p.zone === 'tok_liquids');
  const zoneD = fullClassic.filter((p) => p.zone === 'spices_seasonings');

  assert.equal(zoneA.length, 1);
  assert.equal(zoneB.length, 5);
  assert.equal(zoneC.length, 5);
  assert.equal(zoneD.length, 3);

  const maxZoneARight = Math.max(...zoneA.map((p) => p.localX + p.width / 2));
  const minZoneBLeft = Math.min(...zoneB.map((p) => p.localX - p.width / 2));
  const maxZoneBRight = Math.max(...zoneB.map((p) => p.localX + p.width / 2));
  const minZoneCLeft = Math.min(...zoneC.map((p) => p.localX - p.width / 2));
  assert.ok(
    maxZoneARight < minZoneBLeft,
    'Zone A (Main Fuchka Station) sits cleanly to the left of Zone B (Solids)',
  );
  assert.ok(
    maxZoneBRight < minZoneCLeft,
    'Zone B (Solids) sits cleanly to the left of Zone C (Tok & Liquids)',
  );

  // Existing containers retain exact stable positions as new ingredients unlock
  const fullById = new Map(fullClassic.map((p) => [p.id, p]));
  for (const prev of [...day1, ...midGame]) {
    const next = fullById.get(prev.id)!;
    assert.equal(
      next.localX,
      prev.localX,
      `${prev.id} X position remains stable after unlocking more ingredients`,
    );
    assert.equal(
      next.localY,
      prev.localY,
      `${prev.id} Y position remains stable after unlocking more ingredients`,
    );
  }
});

test('computePrepGridPlacements places Doi Fuchka vessels cleanly across all 4 zones without overlap', () => {
  const fullDoi = [
    'shells',
    'aloo_chola',
    'onion',
    'cilantro',
    'chili',
    'tamarind_tok',
    'bhaja_masala',
    'black_salt',
    'sweet_yogurt',
    'tamarind_chutney',
    'sev_bhujia',
    'crisp_cucumber',
  ];
  const placements = computePrepGridPlacements('doi_fuchka', fullDoi);
  assert.equal(placements.length, 11);
  assert.equal(
    placements.some(
      (p) =>
        p.id === 'sweet_yogurt' &&
        p.zone === 'tok_liquids' &&
        p.shelfTier === 'counter_ledge',
    ),
    true,
  );
  assert.equal(
    placements.some(
      (p) => p.id === 'tamarind_chutney' && p.zone === 'tok_liquids',
    ),
    true,
  );
  assert.equal(
    placements.some(
      (p) => p.id === 'sev_bhujia' && p.zone === 'solids_garnishes',
    ),
    true,
  );
  assert.equal(
    placements.some(
      (p) => p.id === 'crisp_cucumber' && p.zone === 'solids_garnishes',
    ),
    true,
  );
  assert.equal(
    placements.some((p) => p.id === 'tamarind_tok'),
    false,
  );
  assertNoOverlap(placements);
});

test('collapsible OrderTicketCard state defaults collapsed, preserves state on pause/same order, and auto-collapses on new order', () => {
  const initial = createOrderTicketState(1);
  assert.equal(initial.activeOrderId, 1);
  assert.equal(initial.isExpanded, false);

  const expanded = toggleOrderTicketExpanded(initial);
  assert.equal(expanded.isExpanded, true);

  // Same order sync (e.g., pausing or opening Recipe Book / MyPad) preserves expanded state
  const afterPauseSync = syncOrderTicketForOrder(expanded, 1);
  assert.equal(afterPauseSync.isExpanded, true);

  // New customer order automatically resets to collapsed
  const nextOrder = syncOrderTicketForOrder(afterPauseSync, 2);
  assert.equal(nextOrder.activeOrderId, 2);
  assert.equal(nextOrder.isExpanded, false);

  // Explicit expand & collapse helpers work cleanly
  const opened = setOrderTicketExpanded(nextOrder, true);
  assert.equal(opened.isExpanded, true);
  const closed = toggleOrderTicketExpanded(opened);
  assert.equal(closed.isExpanded, false);

  // Compact badge summaries cover pending, mismatch, and READY states
  const pendingSummary = summarizeOrderTicketProgress({
    rowStatuses: ['met', 'met', 'pending', 'pending', 'pending', 'pending'],
    allRequirementsMet: false,
  });
  assert.equal(pendingSummary.badgeLabel, '2/6');
  assert.equal(pendingSummary.hasMismatch, false);

  const mismatchSummary = summarizeOrderTicketProgress({
    rowStatuses: ['met', 'met', 'mismatch', 'pending', 'pending', 'pending'],
    allRequirementsMet: false,
  });
  assert.equal(mismatchSummary.badgeLabel, '! 2/6');
  assert.equal(mismatchSummary.hasMismatch, true);

  const readySummary = summarizeOrderTicketProgress({
    rowStatuses: ['met', 'met', 'met', 'met', 'met', 'met'],
    allRequirementsMet: true,
  });
  assert.equal(readySummary.badgeLabel, 'READY ✓');
  assert.equal(readySummary.allRequirementsMet, true);
});

test('buildPreviewPlateForRecipe and getRecipeBookDetailSpec cover all 11 recipes cleanly', () => {
  assert.equal(FUCHKA_RECIPE_CATALOG.length, 11);
  for (const recipe of FUCHKA_RECIPE_CATALOG) {
    const plate = buildPreviewPlateForRecipe(recipe.id);
    assert.equal(plate.hasPlate, true, `${recipe.id} preview has plate`);
    assert.equal(getPlateDishType(plate), recipe.dish, `${recipe.id} dish matches`);
    assert.equal(canServePlate(plate), true, `${recipe.id} preview is servable`);

    const detail = getRecipeBookDetailSpec(recipe.id);
    assert.equal(detail.baseChecks.length, 2);
    assert.ok(
      detail.ingredientSlots.length >= 3 && detail.ingredientSlots.length <= 8,
      `${recipe.id} fits inside 2x4 circular ingredient grid`,
    );
  }
});
