import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREP_TABLE_BOUNDS,
  computePrepGridPlacements,
} from './prepGridLayout';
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
      `${a.id} left edge inside prep table`,
    );
    assert.ok(
      a.localX + a.width / 2 <=
        PREP_TABLE_BOUNDS.tableX + PREP_TABLE_BOUNDS.tableW,
      `${a.id} right edge inside prep table`,
    );
    assert.ok(
      a.localY - a.height / 2 >= PREP_TABLE_BOUNDS.tableY,
      `${a.id} top edge inside prep table`,
    );
    assert.ok(
      a.localY + a.height / 2 <= PREP_TABLE_BOUNDS.binAreaBottomY,
      `${a.id} bottom edge above assembly mat`,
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
        `Bins ${a.id} and ${b.id} must never overlap`,
      );
    }
  }
}

test('computePrepGridPlacements lays out Day 1 starter Classic bins cleanly without overlap', () => {
  const starter = ['shells', 'aloo_chola', 'onion', 'cilantro', 'chili', 'tamarind_tok'];
  const placements = computePrepGridPlacements('classic_fuchka', starter);
  assert.equal(placements.length, 6);
  assert.deepEqual(
    placements.map((p) => p.id),
    ['shells', 'aloo_chola', 'tamarind_tok', 'onion', 'cilantro', 'chili'],
  );
  assertNoOverlap(placements);
});

test('computePrepGridPlacements displays all 14 unlocked Classic bins simultaneously in stainless rows', () => {
  const fullClassic = [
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
  ];
  const placements = computePrepGridPlacements('classic_fuchka', fullClassic);
  assert.equal(placements.length, 14);
  assertNoOverlap(placements);
  // 3 base bins + 11 grid bins across 3 rows (rows 0, 1, 2)
  const gridBins = placements.filter((p) => p.columnGroup === 'grid');
  assert.equal(gridBins.length, 11);
  assert.equal(Math.max(...gridBins.map((p) => p.row)), 2);
});

test('computePrepGridPlacements switches left base row 2 to Sweet Doi and displays all Doi bins simultaneously', () => {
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
  assert.equal(placements.length, 11); // 3 base + 8 grid
  assert.equal(
    placements.some((p) => p.id === 'sweet_yogurt' && p.columnGroup === 'base'),
    true,
  );
  assert.equal(
    placements.some((p) => p.id === 'tamarind_tok'),
    false,
  );
  assertNoOverlap(placements);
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
