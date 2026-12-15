import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ActionThrottleGuard,
  SoundCooldownTracker,
  computeDragTiltDeg,
  getCustomerReactionProfile,
  getMotionDuration,
  getOrderTicketProgress,
  getSlotNaturalTransform,
  getValidPrepTargets,
} from './prepFeedbackLogic';
import {
  applyGarnishToSlot,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
} from './prepState';
import type { FuchkaOrderSpec } from './recipes';

const SAMPLE_SPEC: FuchkaOrderSpec = {
  dish: 'classic_fuchka',
  pieceCount: 4,
  spiceLevel: 'medium',
  tokLevel: 'extra',
  includeOnion: true,
  includeCilantro: false,
  includeBhajaMasala: true,
};

test('getOrderTicketProgress tracks live completion and catches excluded garnish mismatches', () => {
  let plate = createEmptyPlateState();
  const emptyProg = getOrderTicketProgress(plate, SAMPLE_SPEC);
  assert.equal(emptyProg.allRequirementsMet, false);
  assert.equal(emptyProg.rowStatuses.length, 7);
  assert.ok(emptyProg.rowStatuses.every((s) => s === 'pending'));

  plate = placeServingPlate(plate).state;
  for (let i = 0; i < 4; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    plate = applyGarnishToSlot(plate, i, 'onion').state;
    plate = applyGarnishToSlot(plate, i, 'chili').state;
    plate = applyGarnishToSlot(plate, i, 'bhaja_masala').state;
  }

  // Only 1x tok poured when extra (2x) is requested
  plate = pourTamarindTok(plate).state;
  const partial = getOrderTicketProgress(plate, SAMPLE_SPEC);
  assert.equal(partial.allRequirementsMet, false);
  assert.equal(partial.rowStatuses[0], 'met'); // shells
  assert.equal(partial.rowStatuses[1], 'met'); // filling
  assert.equal(partial.rowStatuses[2], 'met'); // onion
  assert.equal(partial.rowStatuses[3], 'met'); // cilantro none
  assert.equal(partial.rowStatuses[4], 'met'); // medium spice
  assert.equal(partial.rowStatuses[5], 'pending'); // tok needs 2x
  assert.equal(partial.rowStatuses[6], 'met'); // bhaja masala

  // Pouring 2nd tok completes every ticket row
  plate = pourTamarindTok(plate).state;
  const complete = getOrderTicketProgress(plate, SAMPLE_SPEC);
  assert.equal(complete.allRequirementsMet, true);
  assert.ok(complete.rowStatuses.every((s) => s === 'met'));

  // Accidentally adding excluded cilantro marks row 3 as mismatch
  const withCilantro = applyGarnishToSlot(plate, 0, 'cilantro').state;
  const mismatched = getOrderTicketProgress(withCilantro, SAMPLE_SPEC);
  assert.equal(mismatched.allRequirementsMet, false);
  assert.equal(mismatched.rowStatuses[3], 'mismatch');
});

test('getValidPrepTargets accurately guides slots, katori, and plate mat per tool', () => {
  let plate = createEmptyPlateState();
  assert.equal(getValidPrepTargets(plate, 'plate').plateMatValid, true);
  assert.equal(getValidPrepTargets(plate, 'shells').validSlotIndices.length, 0);

  plate = placeServingPlate(plate).state;
  assert.equal(getValidPrepTargets(plate, 'shells').validSlotIndices.length, 6);
  assert.equal(getValidPrepTargets(plate, 'tamarind_tok').katoriValid, true);

  plate = placeShellInSlot(plate, 0).state;
  plate = placeShellInSlot(plate, 1).state;
  plate = crackShellInSlot(plate, 1).state;
  plate = placeShellInSlot(plate, 2).state;
  plate = crackShellInSlot(plate, 2).state;
  plate = fillShellInSlot(plate, 2).state;

  // Bare hands highlight only whole (crackable) shells
  assert.deepEqual(getValidPrepTargets(plate, null).validSlotIndices, [0]);
  // Aloo & Chola highlights only cracked shells
  assert.deepEqual(getValidPrepTargets(plate, 'aloo_chola').validSlotIndices, [1]);
  // Garnishes highlight only filled shells missing that garnish
  assert.deepEqual(getValidPrepTargets(plate, 'onion').validSlotIndices, [2]);

  plate = applyGarnishToSlot(plate, 2, 'onion').state;
  assert.deepEqual(getValidPrepTargets(plate, 'onion').validSlotIndices, []);
  // Chili still valid on slot 2 up to level 2
  assert.deepEqual(getValidPrepTargets(plate, 'chili').validSlotIndices, [2]);
  plate = applyGarnishToSlot(plate, 2, 'chili').state;
  assert.deepEqual(getValidPrepTargets(plate, 'chili').validSlotIndices, [2]);
  plate = applyGarnishToSlot(plate, 2, 'chili').state;
  assert.deepEqual(getValidPrepTargets(plate, 'chili').validSlotIndices, []);

  // Tok stops highlighting katori at level 2
  plate = pourTamarindTok(plate).state;
  assert.equal(getValidPrepTargets(plate, 'tamarind_tok').katoriValid, true);
  plate = pourTamarindTok(plate).state;
  assert.equal(getValidPrepTargets(plate, 'tamarind_tok').katoriValid, false);
});

test('ActionThrottleGuard blocks accidental double-taps on same target while allowing distinct targets', () => {
  const guard = new ActionThrottleGuard();
  assert.equal(guard.tryAcquire('slot:0:chili', 120, 1000), true);
  assert.equal(guard.tryAcquire('slot:0:chili', 120, 1045), false);
  assert.equal(guard.tryAcquire('slot:1:chili', 120, 1045), true);
  assert.equal(guard.tryAcquire('slot:0:chili', 120, 1130), true);
  guard.reset();
  assert.equal(guard.tryAcquire('slot:0:chili', 120, 1135), true);
});

test('SoundCooldownTracker throttles overlap and cycles sound variants', () => {
  const tracker = new SoundCooldownTracker();
  assert.equal(tracker.canPlay('shell_crack', 50, 500), true);
  assert.equal(tracker.canPlay('shell_crack', 50, 520), false);
  assert.equal(tracker.canPlay('shell_crack', 50, 560), true);

  assert.equal(tracker.nextVariant('shell_crack', 3), 0);
  assert.equal(tracker.nextVariant('shell_crack', 3), 1);
  assert.equal(tracker.nextVariant('shell_crack', 3), 2);
  assert.equal(tracker.nextVariant('shell_crack', 3), 0);
});

test('reduced motion helpers, natural slot transforms, and customer reaction profiles behave predictably', () => {
  assert.equal(getMotionDuration(240, false), 240);
  assert.ok(getMotionDuration(240, true) <= 80);
  assert.equal(computeDragTiltDeg(20, true), 0);
  assert.ok(computeDragTiltDeg(50, false) <= 9);
  assert.ok(computeDragTiltDeg(-50, false) >= -9);

  const t0 = getSlotNaturalTransform(0);
  const t1 = getSlotNaturalTransform(1);
  assert.notEqual(t0.shellAngleDeg, t1.shellAngleDeg);

  assert.equal(
    getCustomerReactionProfile('perfect', 'spice_enthusiast', 'bounce').style,
    'joyful_hop',
  );
  assert.equal(
    getCustomerReactionProfile('perfect', 'busy_commuter', 'hurry').style,
    'brisk_nod',
  );
  assert.equal(
    getCustomerReactionProfile('perfect', 'detail_foodie', 'quiet').style,
    'impressed_sparkle',
  );
  assert.equal(
    getCustomerReactionProfile('good', 'friendly', 'stroll').style,
    'polite_nod',
  );
  assert.equal(
    getCustomerReactionProfile('needs_work', 'regular', 'walk').style,
    'gentle_slump',
  );
});
