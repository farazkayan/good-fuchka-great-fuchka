import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FLOOR_WALKABLE_LIMITS,
  REPRESENTATIVE_FLOOR_OBJECTS,
  buildWalkableFloorPolygon,
  clampToWalkableFloor,
  computeInteractionRect,
  computePerspectiveScaleAtY,
  getMinWalkableFloorYAtX,
  getWalkableXSpanAtY,
  parseFloorLayoutPositions,
  serializeFloorLayoutPositions,
} from './floorModel25d';
import {
  CANONICAL_REF_FLOOR_Y,
  FURNITURE_GROUNDING_PROFILES,
  computeFootContactWorldPoints,
  computeFootprintVerticalSpan,
  getGroundingProfile,
} from './furnitureMetadata25d';
import { buildFootprintShadowCacheKey } from '../../game/customization/ShadowRenderer';
import {
  FLOOR_BAND_MAX_DEPTH,
  FLOOR_BAND_MIN_DEPTH,
  FLOOR_SHADOW_BAND_BASE,
  FLOOR_SHADOW_BAND_SPAN,
  RENDER_BAND_LIMITS_25D,
  computeFloorShadowDepth,
  computeFloorSortOrder,
  type SortableFloorItem,
} from './depthSorter25d';
import { summarizeFrameTimes } from './benchmarkMetrics';

describe('Task 017.8 — 2.5D Walkable Floor & Perspective Model', () => {
  it('keeps clamped coordinates strictly inside walkable floor bounds and clear of counter & corridor', () => {
    const tooHigh = clampToWalkableFloor(700, 120);
    assert.ok(
      tooHigh.y >= getMinWalkableFloorYAtX(tooHigh.x),
      `Expected y (${tooHigh.y}) >= min floor Y at x=${tooHigh.x}`,
    );

    const tooLow = clampToWalkableFloor(700, 680);
    assert.ok(
      tooLow.y <= FLOOR_WALKABLE_LIMITS.maxY,
      `Expected y (${tooLow.y}) <= ${FLOOR_WALKABLE_LIMITS.maxY}`,
    );

    const inCorridor = clampToWalkableFloor(180, 520, 28, false);
    assert.ok(
      inCorridor.x >= FLOOR_WALKABLE_LIMITS.customerCorridorRightX,
      `Expected x (${inCorridor.x}) to remain clear of customer corridor (>= ${FLOOR_WALKABLE_LIMITS.customerCorridorRightX})`,
    );

    const pastRightWall = clampToWalkableFloor(1260, 470, 28, false);
    const backSpan = getWalkableXSpanAtY(pastRightWall.y, 28, false);
    assert.ok(
      pastRightWall.x <= backSpan.maxX,
      `Expected x (${pastRightWall.x}) <= diagonal wall maxX (${backSpan.maxX})`,
    );
  });

  it('produces a valid walkable polygon and monotonically increasing perspective scale with floor Y', () => {
    const poly = buildWalkableFloorPolygon();
    assert.ok(poly.length >= 5);
    for (const pt of poly) {
      assert.ok(pt.y >= FLOOR_WALKABLE_LIMITS.minY && pt.y <= FLOOR_WALKABLE_LIMITS.maxY);
    }

    const backScale = computePerspectiveScaleAtY(468, CANONICAL_REF_FLOOR_Y);
    const midScale = computePerspectiveScaleAtY(CANONICAL_REF_FLOOR_Y, CANONICAL_REF_FLOOR_Y);
    const frontScale = computePerspectiveScaleAtY(560, CANONICAL_REF_FLOOR_Y);

    assert.equal(midScale, 1);
    assert.ok(backScale < midScale, `backScale (${backScale}) should be < midScale (${midScale})`);
    assert.ok(frontScale > midScale, `frontScale (${frontScale}) should be > midScale (${midScale})`);
    assert.ok(backScale >= 0.74 && frontScale <= 1.24);
  });

  it('computes interaction hit rectangle directly from floor-contact anchor and artwork origin', () => {
    const rect = computeInteractionRect(734, 552, 0.5, 0.87, 100, 124);
    assert.equal(rect.x, Math.round(734 - 100 * 0.5));
    assert.equal(rect.y, Math.round(552 - 124 * 0.87));
    assert.equal(rect.width, 100);
    assert.equal(rect.height, 124);
  });

  it('defines representative dining furniture with valid initial anchors inside the walkable room', () => {
    const tables = REPRESENTATIVE_FLOOR_OBJECTS.filter((o) => o.kind === 'table');
    const chairs = REPRESENTATIVE_FLOOR_OBJECTS.filter((o) => o.kind === 'chair');
    const plants = REPRESENTATIVE_FLOOR_OBJECTS.filter((o) => o.kind === 'plant');
    assert.equal(tables.length, 3);
    assert.equal(chairs.length, 6);
    assert.equal(plants.length, 2);

    for (const obj of REPRESENTATIVE_FLOOR_OBJECTS) {
      if (obj.parentObjectId) continue;
      assert.ok(
        obj.initialY >= FLOOR_WALKABLE_LIMITS.minY &&
          obj.initialY <= FLOOR_WALKABLE_LIMITS.maxY,
        `${obj.id} initialY (${obj.initialY}) outside walkable floor`,
      );
    }
  });
});

describe('Task 017.8.1 — Pixel-Measured Furniture Grounding, Multi-Leg Contacts & Persistence', () => {
  it('enforces a single unified canonical refFloorY and valid measured foot contacts for every profile', () => {
    for (const profile of Object.values(FURNITURE_GROUNDING_PROFILES)) {
      assert.ok(profile.footContacts.length >= 1, `${profile.id} must define foot contacts`);
      assert.ok(
        profile.contactOriginY >= profile.highestFootNy &&
          profile.contactOriginY <= profile.lowestFootNy,
        `${profile.id} contactOriginY (${profile.contactOriginY}) must lie between highestFootNy (${profile.highestFootNy}) and lowestFootNy (${profile.lowestFootNy})`,
      );
      for (const pt of profile.footContacts) {
        assert.ok(pt.nx >= 0 && pt.nx <= 1, `${profile.id}.${pt.id} nx out of [0..1]`);
        assert.ok(pt.ny >= 0 && pt.ny <= 1, `${profile.id}.${pt.id} ny out of [0..1]`);
        assert.ok(pt.contactStrength > 0 && pt.contactStrength <= 1);
      }
    }

    // All floor items share the single unified CANONICAL_REF_FLOOR_Y = 520
    for (const obj of REPRESENTATIVE_FLOOR_OBJECTS) {
      assert.equal(obj.refFloorY, CANONICAL_REF_FLOOR_Y, `${obj.id} must use canonical refFloorY`);
    }

    // Chairs match the artist's painted 1:1 height ratio relative to the bistro table (~1.10x taller)
    const tableProfile = getGroundingProfile('bistro_table');
    const chairLProfile = getGroundingProfile('bistro_chair_left');
    const chairRProfile = getGroundingProfile('bistro_chair_right');
    assert.ok(
      chairLProfile.canonicalFitHeight > tableProfile.canonicalFitHeight,
      'Bistro chairs must be slightly taller than the round bistro table, matching the source artwork',
    );
    assert.equal(chairLProfile.canonicalFitHeight, chairRProfile.canonicalFitHeight);

    // Right-facing chairs use the native hand-painted right chair texture (no flipX lighting inversion)
    const rightChairs = REPRESENTATIVE_FLOOR_OBJECTS.filter((o) => o.id.endsWith('_r'));
    assert.equal(rightChairs.length, 3);
    for (const ch of rightChairs) {
      assert.equal(ch.customTextureKey, 'rc_crop_bistro_chair_right_default');
      assert.equal(ch.flipX, false);
    }
  });

  it('places every single leg tip strictly on the tiled floor between rear baseboard and foreground counter lip', () => {
    for (const obj of REPRESENTATIVE_FLOOR_OBJECTS) {
      if (obj.parentObjectId) continue;
      const profile = getGroundingProfile(obj.groundingProfileId);
      const scale = computePerspectiveScaleAtY(obj.initialY, obj.refFloorY);
      const displayW = obj.baseFitWidth * scale;
      const displayH = obj.baseFitHeight * scale;
      const span = computeFootprintVerticalSpan(obj.initialY, displayH, profile);

      assert.ok(
        span.rearFootY >= FLOOR_WALKABLE_LIMITS.baseboardY,
        `${obj.id} rear foot (${span.rearFootY}) climbs onto rear wainscoting (< ${FLOOR_WALKABLE_LIMITS.baseboardY})`,
      );
      assert.ok(
        span.frontFootY <= FLOOR_WALKABLE_LIMITS.counterLipClearanceY,
        `${obj.id} front foot (${span.frontFootY}) crosses foreground counter lip (> ${FLOOR_WALKABLE_LIMITS.counterLipClearanceY})`,
      );

      const feet = computeFootContactWorldPoints(
        obj.initialX,
        obj.initialY,
        displayW,
        displayH,
        profile,
        Boolean(obj.flipX),
      );
      assert.equal(feet.length, profile.footContacts.length);
      for (const ft of feet) {
        assert.ok(
          ft.x >= FLOOR_WALKABLE_LIMITS.customerCorridorRightX,
          `${obj.id} foot ${ft.id} (x=${ft.x}) encroaches on customer doorway corridor`,
        );
      }
    }
  });

  it('quantizes footprint shadow cache keys to 4px increments for zero per-frame shadow regeneration', () => {
    const k1 = buildFootprintShadowCacheKey('bistro_chair_left', 82.1, 'daylight');
    const k2 = buildFootprintShadowCacheKey('bistro_chair_left', 83.4, 'daylight');
    const kEvening = buildFootprintShadowCacheKey('bistro_chair_left', 82.1, 'evening');
    assert.equal(k1, k2, 'Nearby widths within 4px quantization bucket must share one cached shadow');
    assert.notEqual(k1, kEvening, 'Daylight and evening bands must cache separately');
  });

  it('serializes, restores, and safely rejects corrupted persisted floor layouts', () => {
    const encoded = serializeFloorLayoutPositions({
      table_center: { x: 748, y: 536 },
      chair_center_l: { x: 682, y: 546 },
    });
    const decoded = parseFloorLayoutPositions(encoded);
    assert.deepEqual(decoded, {
      table_center: { x: 748, y: 536 },
      chair_center_l: { x: 682, y: 546 },
    });

    assert.deepEqual(parseFloorLayoutPositions(null), {});
    assert.deepEqual(parseFloorLayoutPositions('{invalid json'), {});
    assert.deepEqual(
      parseFloorLayoutPositions(JSON.stringify({ version: 1, positions: { bad: { x: 'nope', y: 1 } } })),
      {},
    );
  });
});

describe('Task 017.8 — Deterministic 2.5D Y-Depth & Shadow Band Sorter', () => {
  it('sorts representative furniture back-to-front inside [9.0, 12.8] with parented tabletops strictly above their table', () => {
    const items: SortableFloorItem[] = REPRESENTATIVE_FLOOR_OBJECTS.map((spec) => ({
      id: spec.id,
      kind: spec.kind,
      floorContactY: spec.initialY,
      sortingOffset: spec.sortingOffset,
      tieBreakerOrder: spec.tieBreakerOrder,
      parentObjectId: spec.parentObjectId,
    }));

    const sorted = computeFloorSortOrder(items);
    assert.equal(sorted.length, items.length);

    const byId = new Map(sorted.map((s) => [s.id, s]));

    for (const entry of sorted) {
      assert.ok(
        entry.renderDepth >= FLOOR_BAND_MIN_DEPTH &&
          entry.renderDepth <= FLOOR_BAND_MAX_DEPTH,
        `${entry.id} depth ${entry.renderDepth} escaped floor band`,
      );
    }

    // Back-to-front ordering: window bench (478) < right table (511) < left table (516) < center table (541)
    assert.ok(byId.get('bench_window_center')!.renderDepth < byId.get('table_right')!.renderDepth);
    assert.ok(byId.get('table_right')!.renderDepth < byId.get('table_left')!.renderDepth);
    assert.ok(byId.get('table_left')!.renderDepth < byId.get('table_center')!.renderDepth);

    const centerTableDepth = byId.get('table_center')!.renderDepth;
    assert.ok(byId.get('tabletop_center_condiments')!.renderDepth > centerTableDepth);
    assert.ok(byId.get('tabletop_center_chai')!.renderDepth > centerTableDepth);
  });

  it('dynamically flips occlusion depth when dragging a chair from behind a table to in front of it', () => {
    const baseItems: SortableFloorItem[] = [
      {
        id: 'table_center',
        kind: 'table',
        floorContactY: 525,
        sortingOffset: 0,
        tieBreakerOrder: 45,
      },
      {
        id: 'tabletop_center_chai',
        kind: 'tabletop',
        floorContactY: 433,
        sortingOffset: 4,
        tieBreakerOrder: 49,
        parentObjectId: 'table_center',
      },
      {
        id: 'chair_center_l',
        kind: 'chair',
        floorContactY: 500,
        sortingOffset: 0,
        tieBreakerOrder: 40,
      },
    ];

    const behindResult = new Map(computeFloorSortOrder(baseItems).map((r) => [r.id, r]));
    assert.ok(
      behindResult.get('chair_center_l')!.renderDepth <
        behindResult.get('table_center')!.renderDepth,
      'Chair at y=500 should render behind table at y=525',
    );

    const frontItems = baseItems.map((item) =>
      item.id === 'chair_center_l' ? { ...item, floorContactY: 550 } : item,
    );
    const frontResult = new Map(computeFloorSortOrder(frontItems).map((r) => [r.id, r]));
    assert.ok(
      frontResult.get('chair_center_l')!.renderDepth >
        frontResult.get('tabletop_center_chai')!.renderDepth,
      'Chair dragged in front of table (y=550) should occlude both the table and its tabletop props',
    );
  });

  it('breaks equal-baseline ties deterministically without flicker regardless of input order', () => {
    const a: SortableFloorItem = {
      id: 'chair_a',
      kind: 'chair',
      floorContactY: 520,
      sortingOffset: 0,
      tieBreakerOrder: 10,
    };
    const b: SortableFloorItem = {
      id: 'chair_b',
      kind: 'chair',
      floorContactY: 520,
      sortingOffset: 0,
      tieBreakerOrder: 20,
    };

    const order1 = computeFloorSortOrder([a, b]).map((r) => r.id);
    const order2 = computeFloorSortOrder([b, a]).map((r) => r.id);
    assert.deepEqual(order1, ['chair_a', 'chair_b']);
    assert.deepEqual(order2, ['chair_a', 'chair_b']);
  });

  it('keeps floor shadows strictly above rugs and strictly below all upright furniture and foreground bands', () => {
    const minShadow = computeFloorShadowDepth(0, 14);
    const maxShadow = computeFloorShadowDepth(13, 14);

    assert.ok(minShadow >= FLOOR_SHADOW_BAND_BASE);
    assert.ok(maxShadow <= FLOOR_SHADOW_BAND_BASE + FLOOR_SHADOW_BAND_SPAN);
    assert.ok(minShadow > RENDER_BAND_LIMITS_25D.FLOOR_RUGS);
    assert.ok(maxShadow < RENDER_BAND_LIMITS_25D.FLOOR_FURNITURE_MIN);
    assert.ok(RENDER_BAND_LIMITS_25D.FLOOR_FURNITURE_MAX < RENDER_BAND_LIMITS_25D.CEILING_LIGHTS);
    assert.ok(RENDER_BAND_LIMITS_25D.CEILING_LIGHTS < RENDER_BAND_LIMITS_25D.CUSTOMER);
    assert.ok(RENDER_BAND_LIMITS_25D.CUSTOMER < RENDER_BAND_LIMITS_25D.COUNTER_CABINET);
    assert.ok(RENDER_BAND_LIMITS_25D.COUNTER_PROPS < RENDER_BAND_LIMITS_25D.DIALOGUE_BUBBLE);
  });
});

describe('Task 017.8 — Benchmark Metrics & Zero-Three.js Isolation', () => {
  it('accurately summarizes frame deltas into FPS, median, p95, p99, and peak spike metrics', () => {
    const empty = summarizeFrameTimes([]);
    assert.equal(empty.sampleCount, 0);
    assert.equal(empty.avgFps, 0);

    const samples = [
      ...Array.from({ length: 95 }, () => 16.67),
      25,
      25,
      25,
      25,
      80,
    ];
    const summary = summarizeFrameTimes(samples);
    assert.equal(summary.sampleCount, 100);
    assert.equal(summary.medianFrameMs, 16.67);
    assert.equal(summary.p95FrameMs, 16.67);
    assert.equal(summary.p99FrameMs, 25);
    assert.equal(summary.maxFrameMs, 80);
    assert.equal(summary.minFrameMs, 16.67);
    assert.ok(summary.avgFps > 55 && summary.avgFps < 60);
  });

  it('contains zero Three.js or 3D renderer imports inside src/prototype/restaurant25d/', () => {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

    assert.ok(files.length >= 7, 'Expected at least 7 2.5D implementation modules');

    const forbiddenPattern =
      /from\s+['"](?:three|.*restaurant3d|.*renderer3d)['"]|import\s+['"]three['"]/;

    for (const file of files) {
      const content = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.ok(
        !forbiddenPattern.test(content),
        `Module ${file} must NOT import Three.js or 3D renderer code`,
      );
    }
  });
});
