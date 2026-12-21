import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACK_WALL_COLUMNS,
  COUNTER_FINISH_OPTIONS,
  COUNTER_PROP_PLACEMENTS,
  DOORWAY_3D,
  FLOOR_FINISH_OPTIONS,
  FLOOR_FURNITURE_PLACEMENTS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PENDANT_PLACEMENTS,
  ROOM_METRICS,
  WALL_FINISH_OPTIONS,
  WINDOW_BAYS_3D,
  computeFittedStageRect,
  projectWorldToLogical,
  unprojectLogicalToHorizontalPlane,
} from './roomModel';

test('calibrated 1-point perspective camera aligns back wall and vanishing point with Maple Row', () => {
  // Vanishing point projects to (640, 271)
  const farCenter = projectWorldToLogical({ x: 0, y: ROOM_METRICS.eyeY, z: -1000 });
  assert.ok(Math.abs(farCenter.x - 640) < 0.5, `Expected VP x≈640, got ${farCenter.x}`);
  assert.ok(Math.abs(farCenter.y - 271) < 0.5, `Expected VP y≈271, got ${farCenter.y}`);

  // Back wall left/right edges at z=0 project to x≈140 and x≈1140
  const backLeftFloor = projectWorldToLogical({ x: -ROOM_METRICS.width / 2, y: 0, z: 0 });
  const backRightFloor = projectWorldToLogical({ x: ROOM_METRICS.width / 2, y: 0, z: 0 });
  const backLeftTop = projectWorldToLogical({
    x: -ROOM_METRICS.width / 2,
    y: ROOM_METRICS.height,
    z: 0,
  });

  assert.ok(Math.abs(backLeftFloor.x - 140) < 2, `Expected backLeft x≈140, got ${backLeftFloor.x}`);
  assert.ok(Math.abs(backRightFloor.x - 1140) < 2, `Expected backRight x≈1140, got ${backRightFloor.x}`);
  // Strictly plumb vertical lines (zero keystoning)
  assert.ok(
    Math.abs(backLeftFloor.x - backLeftTop.x) < 1e-6,
    'Vertical corner post must remain strictly vertical in 1-point perspective',
  );
  // Floor & header heights match SHELL_OFFSET_Y = -126 framing
  assert.ok(Math.abs(backLeftFloor.y - 454) < 2, `Expected back floor y≈454, got ${backLeftFloor.y}`);
  assert.ok(Math.abs(backLeftTop.y - 54) < 2, `Expected header beam y≈54, got ${backLeftTop.y}`);
});

test('continuous foreground counter projects edge-to-edge at y=566..644px with cabinet fascia below', () => {
  const { counter } = ROOM_METRICS;
  const backCenter = projectWorldToLogical({ x: 0, y: counter.topY, z: counter.zBack });
  const frontCenter = projectWorldToLogical({ x: 0, y: counter.topY, z: counter.zFront });
  const leftEdge = projectWorldToLogical({ x: -counter.width / 2, y: counter.topY, z: counter.zBack });
  const rightEdge = projectWorldToLogical({ x: counter.width / 2, y: counter.topY, z: counter.zBack });

  assert.ok(Math.abs(backCenter.y - 566) < 2, `Expected counter back y≈566, got ${backCenter.y}`);
  assert.ok(frontCenter.y >= 634 && frontCenter.y <= 656, `Expected counter front y in [634..656], got ${frontCenter.y}`);
  assert.ok(leftEdge.x <= 0, `Counter must extend past left viewport edge (got ${leftEdge.x})`);
  assert.ok(rightEdge.x >= LOGICAL_WIDTH, `Counter must extend past right viewport edge (got ${rightEdge.x})`);
});

test('back wall columns, doorway, and 3 window bays form a continuous watertight storefront span', () => {
  const segments: Array<{ start: number; end: number }> = [
    ...BACK_WALL_COLUMNS.map((c) => ({ start: c.xStart, end: c.xEnd })),
    { start: DOORWAY_3D.xStart, end: DOORWAY_3D.xEnd },
    ...WINDOW_BAYS_3D.map((b) => ({ start: b.xStart, end: b.xEnd })),
  ].sort((a, b) => a.start - b.start);

  assert.equal(segments.length, 9);
  assert.ok(Math.abs(segments[0]!.start - -ROOM_METRICS.width / 2) < 1e-6);
  assert.ok(Math.abs(segments[segments.length - 1]!.end - ROOM_METRICS.width / 2) < 1e-6);

  for (let i = 1; i < segments.length; i++) {
    assert.ok(
      Math.abs(segments[i]!.start - segments[i - 1]!.end) < 1e-6,
      `Gap or overlap between back wall segments ${i - 1} and ${i}`,
    );
  }
});

test('floor furniture and counter props are strictly grounded and respect the doorway walk-in corridor', () => {
  for (const item of FLOOR_FURNITURE_PLACEMENTS) {
    assert.equal(item.worldPos.y, 0, `${item.id} must rest directly on floor y=0`);
    assert.ok(
      item.worldPos.z > 0.3 && item.worldPos.z < ROOM_METRICS.counter.zBack - 0.5,
      `${item.id} z=${item.worldPos.z} must lie inside the dining floor`,
    );
    assert.ok(
      item.logicalX >= 390,
      `${item.id} at x=${item.logicalX} must stay clear of left doorway walk-in route`,
    );

    // Round-trip projection invariant
    const projected = projectWorldToLogical(item.worldPos);
    assert.ok(Math.abs(projected.x - item.logicalX) < 0.5);
    assert.ok(Math.abs(projected.y - item.logicalFootY) < 0.5);
  }

  for (const prop of COUNTER_PROP_PLACEMENTS) {
    assert.equal(
      prop.worldPos.y,
      ROOM_METRICS.counter.topY,
      `${prop.id} must rest directly on counter top`,
    );
    assert.ok(
      prop.worldPos.z >= ROOM_METRICS.counter.zBack &&
        prop.worldPos.z <= ROOM_METRICS.counter.zFront,
      `${prop.id} z=${prop.worldPos.z} must lie on counter slab depth`,
    );
  }
});

test('unprojection round-trip, pendant attachments, finish catalogs, and responsive stage fitting are valid', () => {
  const sample = unprojectLogicalToHorizontalPlane(734, 540, 0);
  const back = projectWorldToLogical(sample);
  assert.ok(Math.abs(back.x - 734) < 1e-4);
  assert.ok(Math.abs(back.y - 540) < 1e-4);

  for (const p of PENDANT_PLACEMENTS) {
    assert.equal(p.cordTopY, ROOM_METRICS.height);
    assert.ok(p.shadeCenterY < p.cordTopY && p.shadeCenterY > 2.2);
  }

  assert.ok(WALL_FINISH_OPTIONS.length >= 9, `Expected >= 9 walls, got ${WALL_FINISH_OPTIONS.length}`);
  assert.ok(FLOOR_FINISH_OPTIONS.length >= 6, `Expected >= 6 floors, got ${FLOOR_FINISH_OPTIONS.length}`);
  assert.ok(COUNTER_FINISH_OPTIONS.length >= 5, `Expected >= 5 counters, got ${COUNTER_FINISH_OPTIONS.length}`);

  // Keep central serving worktop (x = 470..990) completely unobstructed for fuchka plates
  for (const prop of COUNTER_PROP_PLACEMENTS) {
    assert.ok(
      prop.logicalX < 470 || prop.logicalX > 990,
      `Counter prop ${prop.id} at x=${prop.logicalX} must not block central serving zone (470..990)`,
    );
  }

  const desktop = computeFittedStageRect(1280, 720, 0);
  assert.equal(desktop.width, LOGICAL_WIDTH);
  assert.equal(desktop.height, LOGICAL_HEIGHT);

  const mobile = computeFittedStageRect(390, 844, 0);
  assert.equal(mobile.width, 390);
  assert.ok(Math.abs(mobile.width / mobile.height - 16 / 9) < 0.02);
});
