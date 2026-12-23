import type { ExtendedShadowKind } from '../../game/customization/ShadowRenderer';
import {
  COUNTER_SLAB_TOP_Y,
  SHELL_LOGICAL_HEIGHT,
  SHELL_LOGICAL_WIDTH,
  SHELL_OFFSET_Y,
} from '../../game/customization/restaurantAnchors';
import {
  MEASURED_VANISHING_POINT,
  getTracedFloorTopY,
} from '../../game/customization/wallGeometry';
import {
  CANONICAL_REF_FLOOR_Y,
  FURNITURE_GROUNDING_PROFILES,
  type GroundingProfileId,
  type WorldFootContactPoint,
} from './furnitureMetadata25d';

export const STAGE_WIDTH = SHELL_LOGICAL_WIDTH;
export const STAGE_HEIGHT = SHELL_LOGICAL_HEIGHT;

/**
 * Vanishing point in shifted 1280x720 stage coordinates
 * (derived directly from interior_shell_master.png shifted by SHELL_OFFSET_Y = -126).
 */
export const STAGE_VANISHING_POINT = {
  x: MEASURED_VANISHING_POINT.x,
  y: MEASURED_VANISHING_POINT.y + SHELL_OFFSET_Y,
} as const;

export const LAYOUT_STORAGE_KEY_25D = 'gf_proto25d_layout_v1';

export type FloorObjectKind =
  | 'table'
  | 'chair'
  | 'bench'
  | 'plant'
  | 'tabletop';

export interface FloorPoint {
  readonly x: number;
  readonly y: number;
}

export interface FloorBoundsRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Explicit spatial, anchor, sorting, shadow, and interaction metadata for every
 * independent floor-standing (or table-parented) 2.5D object in the dining room.
 *
 * CRITICAL CONTRACT:
 * `(worldX, worldY)` is ALWAYS the object's measured floor-plane contact centroid
 * (derived from the pixel coordinates of its actual legs or planter saucer base),
 * NEVER the centre of the PNG sprite bounds.
 */
export interface FloorObjectSpec {
  readonly id: string;
  readonly label: string;
  readonly kind: FloorObjectKind;
  readonly itemId: string;
  /** Optional custom runtime texture key (e.g. native right-facing bistro chair). */
  readonly customTextureKey?: string;
  /** Measured pixel-accurate grounding & multi-leg footprint profile. */
  readonly groundingProfileId: GroundingProfileId;
  /** Physical floor-contact anchor X in 1280x720 stage space. */
  readonly initialX: number;
  /** Physical floor-contact anchor Y in 1280x720 stage space. */
  readonly initialY: number;
  /** Unified reference floor Y (`CANONICAL_REF_FLOOR_Y = 520`) for physical perspective scale. */
  readonly refFloorY: number;
  /** Sprite origin mapping directly to the measured floor-plane contact centroid. */
  readonly artworkOriginX: number;
  readonly artworkOriginY: number;
  /** Calibrated bounding box at `refFloorY`. */
  readonly baseFitWidth: number;
  readonly baseFitHeight: number;
  /** Optional sorting bias in stage Y pixels for natural chair-to-table occlusion. */
  readonly sortingOffset: number;
  /** Deterministic tie-breaker index when two objects share the exact same sorting baseline. */
  readonly tieBreakerOrder: number;
  readonly flipX?: boolean;
  /** Fallback footprint style for legacy ShadowRenderer compatibility. */
  readonly shadowKind: ExtendedShadowKind | 'none';
  /** Fine multiplier on shadow width relative to sprite displayWidth. */
  readonly shadowWidthScale: number;
  /** Fine vertical pixel offset for shadow contact alignment. */
  readonly shadowOffsetY: number;
  /** Whether this object can be dragged freely across the walkable dining floor. */
  readonly draggable: boolean;
  /** Optional parent object ID (e.g. tabletop props move & depth-sort with their parent table). */
  readonly parentObjectId?: string;
  /** Offset from parent floor-contact anchor at `scale = 1` (scales with parent perspective). */
  readonly parentOffsetX?: number;
  readonly parentOffsetY?: number;
}

export interface FloorObjectRuntimeState {
  readonly spec: FloorObjectSpec;
  worldX: number;
  worldY: number;
  perspectiveScale: number;
  displayWidth: number;
  displayHeight: number;
  sortingBaselineY: number;
  renderDepth: number;
  interactionRect: FloorBoundsRect;
  shadowBounds: FloorBoundsRect | null;
  footContactsWorld: readonly WorldFootContactPoint[];
}

/**
 * Walkable dining floor boundaries derived directly from the measured Maple Row
 * architectural geometry (`getTracedFloorTopY` + `SHELL_OFFSET_Y` to `COUNTER_SLAB_TOP_Y`).
 *
 * Keeps dragged furniture cleanly inside the physical walls, in front of the
 * rear wainscoting, clear of the customer walk-in corridor on the left, and
 * behind the foreground service counter lip.
 */
export const FLOOR_WALKABLE_LIMITS = {
  minY: 466,
  maxY: COUNTER_SLAB_TOP_Y - 6, // 560 — safely behind the y=566 counter lip
  baseboardY: 456,
  counterLipClearanceY: COUNTER_SLAB_TOP_Y - 3, // 563 — front-most leg tip must stay <= 563
  customerCorridorRightX: 378,
  rightWallMarginPx: 38,
  leftWallMarginPx: 42,
} as const;

/**
 * Returns the minimum valid floor-contact Y at a given X coordinate
 * (tracing diagonal side baseboards and rear bay wainscoting).
 */
export function getMinWalkableFloorYAtX(x: number): number {
  const clampedX = Math.max(0, Math.min(STAGE_WIDTH, x));
  const tracedY = getTracedFloorTopY(clampedX) + SHELL_OFFSET_Y;
  return Math.max(FLOOR_WALKABLE_LIMITS.minY, Math.ceil(tracedY) + 8);
}

/**
 * Returns the valid horizontal `[minX, maxX]` span for a floor-contact point at `floorY`,
 * accounting for Maple Row's receding diagonal left/right walls and the customer doorway aisle.
 */
export function getWalkableXSpanAtY(
  floorY: number,
  halfFootprintX = 28,
  allowLeftCorner = false,
): { readonly minX: number; readonly maxX: number } {
  const y = Math.max(FLOOR_WALKABLE_LIMITS.minY, Math.min(FLOOR_WALKABLE_LIMITS.maxY, floorY));
  // Diagonal side baseboard interpolation:
  // Unshifted: x=0 -> y=628 (shifted 502), x=138 -> y=581.5 (shifted 455.5)
  const backCornerY = 581.5 + SHELL_OFFSET_Y; // 455.5
  const edgeWallY = 628.0 + SHELL_OFFSET_Y; // 502.0
  const sideSlopeT = Math.max(0, Math.min(1, (y - backCornerY) / (edgeWallY - backCornerY)));
  const leftWallX = 138 * (1 - sideSlopeT);
  const rightWallX = 1142 + 138 * sideSlopeT;

  const minX = allowLeftCorner
    ? Math.max(leftWallX + halfFootprintX, FLOOR_WALKABLE_LIMITS.leftWallMarginPx)
    : Math.max(
        leftWallX + halfFootprintX,
        FLOOR_WALKABLE_LIMITS.customerCorridorRightX + halfFootprintX * 0.5,
      );
  const maxX = Math.min(
    rightWallX - halfFootprintX,
    STAGE_WIDTH - FLOOR_WALKABLE_LIMITS.rightWallMarginPx,
  );
  return {
    minX: Math.min(minX, maxX),
    maxX,
  };
}

/**
 * Clamps a proposed floor-contact `(x, y)` strictly inside Maple Row's walkable
 * dining room floor polygon so no furniture leg ever floats onto walls/wainscoting,
 * steps over the counter lip, or blocks the customer serving corridor.
 */
export function clampToWalkableFloor(
  x: number,
  y: number,
  halfFootprintX = 28,
  allowLeftCorner = false,
  rearFootOffsetPx = 0,
  frontFootOffsetPx = 0,
): FloorPoint {
  const effectiveMinY = Math.max(
    FLOOR_WALKABLE_LIMITS.minY,
    Math.ceil(FLOOR_WALKABLE_LIMITS.baseboardY + 2 + Math.max(0, rearFootOffsetPx)),
  );
  const effectiveMaxY = Math.min(
    FLOOR_WALKABLE_LIMITS.maxY,
    Math.floor(FLOOR_WALKABLE_LIMITS.counterLipClearanceY - Math.max(0, frontFootOffsetPx)),
  );
  const safeMaxY = Math.max(effectiveMinY, effectiveMaxY);

  const clampedY = Math.max(effectiveMinY, Math.min(safeMaxY, y));
  const span = getWalkableXSpanAtY(clampedY, halfFootprintX, allowLeftCorner);
  const clampedX = Math.max(span.minX, Math.min(span.maxX, x));
  const minYForX = Math.max(
    effectiveMinY,
    getMinWalkableFloorYAtX(clampedX) + Math.max(0, rearFootOffsetPx * 0.5),
  );
  const finalY = Math.max(Math.min(minYForX, safeMaxY), Math.min(safeMaxY, clampedY));
  const finalSpan = getWalkableXSpanAtY(finalY, halfFootprintX, allowLeftCorner);
  return {
    x: Math.round(Math.max(finalSpan.minX, Math.min(finalSpan.maxX, clampedX))),
    y: Math.round(finalY),
  };
}

/**
 * Returns the polygon outlining the walkable dining-room floor zone (for Debug Anchors mode).
 */
export function buildWalkableFloorPolygon(): readonly FloorPoint[] {
  const minY = FLOOR_WALKABLE_LIMITS.minY;
  const maxY = FLOOR_WALKABLE_LIMITS.maxY;
  const backRightSpan = getWalkableXSpanAtY(minY, 16, false);
  const midRightSpan = getWalkableXSpanAtY(502, 16, false);
  const frontSpan = getWalkableXSpanAtY(maxY, 16, false);
  return [
    { x: backRightSpan.minX, y: minY },
    { x: backRightSpan.maxX, y: minY },
    { x: midRightSpan.maxX, y: 502 },
    { x: frontSpan.maxX, y: maxY },
    { x: frontSpan.minX, y: maxY },
  ];
}

/**
 * Calibrated 1-point perspective scale factor relative to a reference floor Y.
 * Uses Maple Row's measured vanishing point (`y = 271` in shifted stage space),
 * gently damped so hand-painted sprites stay crisp and proportional across the
 * full depth of the dining room (`y = 466..560`).
 */
export function computePerspectiveScaleAtY(
  floorY: number,
  refFloorY: number = CANONICAL_REF_FLOOR_Y,
): number {
  const vpY = STAGE_VANISHING_POINT.y; // 271
  const rawRatio = (floorY - vpY) / Math.max(40, refFloorY - vpY);
  const damped = 1 + (rawRatio - 1) * 0.72;
  return Math.max(0.74, Math.min(1.24, damped));
}

/**
 * Computes interaction hit bounds from floor-contact anchor, artwork origin, and display size.
 */
export function computeInteractionRect(
  worldX: number,
  worldY: number,
  originX: number,
  originY: number,
  displayWidth: number,
  displayHeight: number,
): FloorBoundsRect {
  return {
    x: Math.round(worldX - displayWidth * originX),
    y: Math.round(worldY - displayHeight * originY),
    width: Math.round(displayWidth),
    height: Math.round(displayHeight),
  };
}

/**
 * Serializes draggable floor furniture coordinates for lightweight persistence.
 */
export function serializeFloorLayoutPositions(
  positions: Readonly<Record<string, FloorPoint>>,
): string {
  return JSON.stringify({
    version: 1,
    positions,
  });
}

/**
 * Safely parses persisted floor positions, validating finite coordinates and ignoring corrupt payloads.
 */
export function parseFloorLayoutPositions(
  raw: string | null | undefined,
): Readonly<Record<string, FloorPoint>> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as {
      version?: unknown;
      positions?: Record<string, { x?: unknown; y?: unknown }>;
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.positions || typeof parsed.positions !== 'object') {
      return {};
    }
    const result: Record<string, FloorPoint> = {};
    for (const [id, pt] of Object.entries(parsed.positions)) {
      if (
        pt &&
        typeof pt.x === 'number' &&
        typeof pt.y === 'number' &&
        Number.isFinite(pt.x) &&
        Number.isFinite(pt.y)
      ) {
        result[id] = { x: Math.round(pt.x), y: Math.round(pt.y) };
      }
    }
    return result;
  } catch {
    return {};
  }
}

function makeFloorSpec(
  spec: Omit<
    FloorObjectSpec,
    'refFloorY' | 'artworkOriginX' | 'artworkOriginY' | 'baseFitWidth' | 'baseFitHeight'
  >,
): FloorObjectSpec {
  const profile = FURNITURE_GROUNDING_PROFILES[spec.groundingProfileId];
  return {
    ...spec,
    refFloorY: CANONICAL_REF_FLOOR_Y,
    artworkOriginX: profile.contactOriginX,
    artworkOriginY: profile.contactOriginY,
    baseFitWidth: profile.canonicalFitWidth,
    baseFitHeight: profile.canonicalFitHeight,
  };
}

/**
 * Representative Maple Row dining room layout built exclusively from approved
 * existing restaurant assets (`public/assets/restaurant/`).
 *
 * Task 017.8.1 Grounding & Naturalism refinements:
 * - Single unified `CANONICAL_REF_FLOOR_Y = 520` across all pieces so perspective
 *   scaling is 100% physically consistent everywhere on the floor.
 * - Chairs match the artist's painted 1:1 scale ratio relative to their paired
 *   bistro tables (fixing the prior 24% underscaled chair bug).
 * - Right-facing chairs use the artist's native right-hand chair (`topThree[2]`)
 *   with consistent upper-left sunlight highlights instead of `flipX` mirroring.
 * - Organic, breathable café spacing with comfortable aisles, clear doorway
 *   corridor, clean separation between the window bench and center dining table,
 *   and every leg tip verified inside `[baseboardY..counterLipClearanceY]`.
 */
export const REPRESENTATIVE_FLOOR_OBJECTS: readonly FloorObjectSpec[] = [
  // Rear window banquette bench centered cleanly beneath the center window bay
  makeFloorSpec({
    id: 'bench_window_center',
    label: 'Window Banquette Bench',
    kind: 'bench',
    itemId: 'furniture_upholstered_window_bench',
    groundingProfileId: 'window_bench',
    initialX: 736,
    initialY: 475,
    sortingOffset: -2,
    tieBreakerOrder: 10,
    shadowKind: 'bench',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),

  // Pillar plant tucked snugly beside center-left timber column
  makeFloorSpec({
    id: 'plant_window_pillar',
    label: 'Pillar Rubber Fig',
    kind: 'plant',
    itemId: 'plant_rubber_plant',
    groundingProfileId: 'plant_rubber',
    initialX: 604,
    initialY: 478,
    sortingOffset: 1,
    tieBreakerOrder: 15,
    shadowKind: 'plant',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),

  // Dining Group 1 — Left Bay Table + 2 Independent Chairs (east of customer corridor, zero leg collisions)
  makeFloorSpec({
    id: 'chair_left_l',
    label: 'Left Table Chair (W)',
    kind: 'chair',
    itemId: 'furniture_bistro_chair_default',
    groundingProfileId: 'bistro_chair_left',
    initialX: 416,
    initialY: 512,
    sortingOffset: -2,
    tieBreakerOrder: 20,
    shadowKind: 'chair',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),
  makeFloorSpec({
    id: 'chair_left_r',
    label: 'Left Table Chair (E)',
    kind: 'chair',
    itemId: 'furniture_bistro_chair_default',
    customTextureKey: 'rc_crop_bistro_chair_right_default',
    groundingProfileId: 'bistro_chair_right',
    initialX: 560,
    initialY: 517,
    sortingOffset: -1,
    tieBreakerOrder: 21,
    flipX: false,
    shadowKind: 'chair',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),
  makeFloorSpec({
    id: 'table_left',
    label: 'Left Bay Oak Table',
    kind: 'table',
    itemId: 'furniture_bistro_default',
    groundingProfileId: 'bistro_table',
    initialX: 488,
    initialY: 515,
    sortingOffset: 0,
    tieBreakerOrder: 25,
    shadowKind: 'table_round',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),

  // Dining Group 3 — Right Bay Table + 2 Independent Chairs (depth-staggered naturally, zero leg collisions)
  makeFloorSpec({
    id: 'chair_right_l',
    label: 'Right Table Chair (W)',
    kind: 'chair',
    itemId: 'furniture_bistro_chair_default',
    groundingProfileId: 'bistro_chair_left',
    initialX: 920,
    initialY: 514,
    sortingOffset: -1,
    tieBreakerOrder: 30,
    shadowKind: 'chair',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),
  makeFloorSpec({
    id: 'chair_right_r',
    label: 'Right Table Chair (E)',
    kind: 'chair',
    itemId: 'furniture_bistro_chair_default',
    customTextureKey: 'rc_crop_bistro_chair_right_default',
    groundingProfileId: 'bistro_chair_right',
    initialX: 1064,
    initialY: 508,
    sortingOffset: -2,
    tieBreakerOrder: 31,
    flipX: false,
    shadowKind: 'chair',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),
  makeFloorSpec({
    id: 'table_right',
    label: 'Right Bay Oak Table',
    kind: 'table',
    itemId: 'furniture_bistro_default',
    groundingProfileId: 'bistro_table',
    initialX: 992,
    initialY: 511,
    sortingOffset: 0,
    tieBreakerOrder: 35,
    shadowKind: 'table_round',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),

  // Dining Group 2 — Prominent Center-Front Table + 2 Chairs over Perspective Braided Jute Rug
  makeFloorSpec({
    id: 'chair_center_l',
    label: 'Center Table Chair (W)',
    kind: 'chair',
    itemId: 'furniture_bistro_chair_default',
    groundingProfileId: 'bistro_chair_left',
    initialX: 658,
    initialY: 538,
    sortingOffset: -2,
    tieBreakerOrder: 40,
    shadowKind: 'chair',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),
  makeFloorSpec({
    id: 'chair_center_r',
    label: 'Center Table Chair (E)',
    kind: 'chair',
    itemId: 'furniture_bistro_chair_default',
    customTextureKey: 'rc_crop_bistro_chair_right_default',
    groundingProfileId: 'bistro_chair_right',
    initialX: 814,
    initialY: 542,
    sortingOffset: -1,
    tieBreakerOrder: 41,
    flipX: false,
    shadowKind: 'chair',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),
  makeFloorSpec({
    id: 'table_center',
    label: 'Center Dining Table',
    kind: 'table',
    itemId: 'furniture_bistro_default',
    groundingProfileId: 'bistro_table',
    initialX: 736,
    initialY: 542,
    sortingOffset: 0,
    tieBreakerOrder: 45,
    shadowKind: 'table_round',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),

  // Parented Tabletop Props on Center Table (grounded with subtle tabletop contact shadows)
  makeFloorSpec({
    id: 'tabletop_center_condiments',
    label: 'Tabletop Condiment Caddy',
    kind: 'tabletop',
    itemId: 'atlas_wooden_condiment_caddy',
    groundingProfileId: 'tabletop_condiments',
    initialX: 719,
    initialY: 447,
    sortingOffset: 4,
    tieBreakerOrder: 48,
    shadowKind: 'counter_prop',
    shadowWidthScale: 0.9,
    shadowOffsetY: 0,
    draggable: false,
    parentObjectId: 'table_center',
    parentOffsetX: -16,
    parentOffsetY: -89,
  }),
  makeFloorSpec({
    id: 'tabletop_center_chai',
    label: 'Tabletop Chai Cup',
    kind: 'tabletop',
    itemId: 'atlas_chai_cup_and_saucer',
    groundingProfileId: 'tabletop_chai',
    initialX: 755,
    initialY: 450,
    sortingOffset: 4,
    tieBreakerOrder: 49,
    shadowKind: 'counter_prop',
    shadowWidthScale: 0.9,
    shadowOffsetY: 0,
    draggable: false,
    parentObjectId: 'table_center',
    parentOffsetX: 18,
    parentOffsetY: -86,
  }),

  // Far-Right Corner Monstera Planter
  makeFloorSpec({
    id: 'plant_right_corner',
    label: 'Right Corner Monstera',
    kind: 'plant',
    itemId: 'plant_monstera_default',
    groundingProfileId: 'plant_monstera',
    initialX: 1174,
    initialY: 538,
    sortingOffset: 2,
    tieBreakerOrder: 55,
    shadowKind: 'plant',
    shadowWidthScale: 1.0,
    shadowOffsetY: 0,
    draggable: true,
  }),
] as const;
