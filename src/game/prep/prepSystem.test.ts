import test from 'node:test';
import assert from 'node:assert/strict';
import { MENU_PRICING_CONFIG, TIP_ECONOMY_CONFIG } from '../day/economyConfig';
import {
  applyGarnishToSlot,
  canServePlate,
  clearPlate,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  getFilledShellCount,
  getPlacedShellCount,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
  removeShellFromSlot,
} from './prepState';
import { evaluateFuchkaPlate } from './recipeEvaluator';
import type { FuchkaOrderSpec } from './recipes';

const CLASSIC_ORDER: FuchkaOrderSpec = {
  dish: 'classic_fuchka',
  pieceCount: 6,
  spiceLevel: 'medium',
  tokLevel: 'extra',
  includeOnion: true,
  includeCilantro: true,
};

function buildPerfectClassicPlate() {
  let state = createEmptyPlateState();
  state = placeServingPlate(state).state;

  for (let i = 0; i < 6; i += 1) {
    state = placeShellInSlot(state, i).state;
    state = crackShellInSlot(state, i).state;
    state = fillShellInSlot(state, i).state;
    state = applyGarnishToSlot(state, i, 'onion').state;
    state = applyGarnishToSlot(state, i, 'cilantro').state;
    state = applyGarnishToSlot(state, i, 'chili').state;
  }

  state = pourTamarindTok(state).state;
  state = pourTamarindTok(state).state;
  return state;
}

test('enforces natural cooking order: plate -> shell -> crack -> fill -> garnish -> tok', () => {
  let state = createEmptyPlateState();
  assert.equal(canServePlate(state), false);

  // Cannot place shells before placing a plate
  const noPlate = placeShellInSlot(state, 0);
  assert.equal(noPlate.changed, false);

  state = placeServingPlate(state).state;
  state = placeShellInSlot(state, 0).state;
  assert.equal(getPlacedShellCount(state), 1);
  assert.equal(canServePlate(state), true);

  // Cannot fill an uncracked shell
  const fillClosed = fillShellInSlot(state, 0);
  assert.equal(fillClosed.changed, false);
  assert.match(fillClosed.feedback ?? '', /crack/i);

  // Crack then fill
  state = crackShellInSlot(state, 0).state;
  assert.equal(state.slots[0]?.stage, 'cracked');

  // Cannot garnish before filling
  const garnishEmpty = applyGarnishToSlot(state, 0, 'onion');
  assert.equal(garnishEmpty.changed, false);

  state = fillShellInSlot(state, 0).state;
  assert.equal(getFilledShellCount(state), 1);

  state = applyGarnishToSlot(state, 0, 'onion').state;
  state = applyGarnishToSlot(state, 0, 'cilantro').state;
  state = applyGarnishToSlot(state, 0, 'chili').state;
  assert.equal(state.slots[0]?.hasOnion, true);
  assert.equal(state.slots[0]?.hasCilantro, true);
  assert.equal(state.slots[0]?.chiliLevel, 1);

  // Extra spicy second chili sprinkle caps at 2
  state = applyGarnishToSlot(state, 0, 'chili').state;
  assert.equal(state.slots[0]?.chiliLevel, 2);
  assert.equal(applyGarnishToSlot(state, 0, 'chili').changed, false);

  // Removing a shell resets that slot cleanly
  state = removeShellFromSlot(state, 0).state;
  assert.equal(getPlacedShellCount(state), 0);

  // Pouring tok goes 0 -> 1 -> 2 and caps at 2
  state = pourTamarindTok(state).state;
  assert.equal(state.tokLevel, 1);
  state = pourTamarindTok(state).state;
  assert.equal(state.tokLevel, 2);
  assert.equal(pourTamarindTok(state).changed, false);

  // Trash clears everything
  state = clearPlate(state).state;
  assert.equal(state.hasPlate, false);
  assert.equal(state.tokLevel, 0);
});

test('recipe evaluator awards perfect score with varied compliments and payout', () => {
  const plate = buildPerfectClassicPlate();
  const result1 = evaluateFuchkaPlate(plate, CLASSIC_ORDER, 'Clara', 1);
  const result2 = evaluateFuchkaPlate(plate, CLASSIC_ORDER, 'Maya', 2);

  assert.equal(result1.tier, 'perfect');
  assert.equal(result1.accuracyPercent, 100);
  assert.equal(result1.issues.length, 0);
  assert.equal(result1.customerExpression, 'happy');
  const expectedBase =
    MENU_PRICING_CONFIG.classicBaseByPieces[6] + MENU_PRICING_CONFIG.extraTokSurcharge;
  const expectedTip = TIP_ECONOMY_CONFIG.classicPerfectBaseTip[6];
  assert.equal(result1.basePayment, expectedBase);
  assert.equal(result1.tipAmount, expectedTip);
  assert.equal(result1.totalPayout, Number((expectedBase + expectedTip).toFixed(2)));
  assert.notEqual(result1.reactionDialogue, result2.reactionDialogue);
});

test('recipe evaluator flags missing tok, wrong quantity, and excluded onions accurately', () => {
  // Missing tok + only 4 shells
  let plate = createEmptyPlateState();
  plate = placeServingPlate(plate).state;
  for (let i = 0; i < 4; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    plate = applyGarnishToSlot(plate, i, 'onion').state;
    plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    plate = applyGarnishToSlot(plate, i, 'chili').state;
  }

  const partialResult = evaluateFuchkaPlate(plate, CLASSIC_ORDER, 'Clara');
  assert.equal(partialResult.tier, 'good');
  assert.equal(partialResult.issues.length, 2);

  // No-onion mild customer order violated by adding onions & chili
  const mildNoOnionSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 4,
    spiceLevel: 'mild',
    tokLevel: 'regular',
    includeOnion: false,
    includeCilantro: true,
  };
  const mismatch = evaluateFuchkaPlate(plate, mildNoOnionSpec, 'Clara');
  assert.equal(mismatch.tier, 'needs_work');
  assert.ok(mismatch.issues.some((msg) => /onions/i.test(msg)));
  assert.ok(mismatch.issues.some((msg) => /tamarind tok/i.test(msg)));
});
