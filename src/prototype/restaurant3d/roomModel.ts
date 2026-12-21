import {
  COUNTER_MATERIAL_LIST,
  FLOOR_MATERIAL_LIST,
  WALL_MATERIAL_LIST,
} from './materialCatalog';
import type { ShadowFootprintKind } from './proceduralTextures';

/**
 * Pure metric architectural model, calibrated 1-point shifted perspective camera math,
 * and catalog bindings for the isolated Three.js Hybrid 2.5D/3D Restaurant Prototype.
 *
 * Zero DOM or WebGL dependencies — fully unit-testable under `node:test`.
 */

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;

export const ROOM_METRICS = {
  width: 8.4, // x in [-4.20, +4.20]
  height: 3.36, // y in [0, 3.36] (floor to back wall header beam bottom)
  ceilingDeckY: 3.56, // ceiling planking height above beams
  depth: 7.4, // z in [0 (back wall) .. 7.4 (behind camera)]
  wallBackingOffset: 0.06, // wall backing sits behind structural timber posts/studs
  windowRevealDepth: 0.28, // physical storefront wall depth for sunlit plaster reveals
  exteriorPlaneZ: -1.65, // Maple Row exterior street backdrop behind storefront glass

  // Calibrated 1-point perspective camera (horizontal optical axis -> plumb vertical posts)
  fovDeg: 38,
  eyeY: 1.537,
  cameraZ: 8.782,
  viewOffsetY: 89,
  vanishingPointLogical: { x: 640, y: 271 },

  // Continuous full-width foreground service counter (real physical dimensions)
  counter: {
    width: 9.2,
    topY: 0.88,
    slabThickness: 0.044,
    zBack: 6.454,
    zFront: 6.915,
    lipOverhang: 0.028,
  },
} as const;

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Point3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BackWallColumnSpec {
  readonly id: string;
  readonly xStart: number;
  readonly xEnd: number;
}

export interface WindowBay3DSpec {
  readonly id: 'bay_left' | 'bay_center' | 'bay_right';
  readonly label: string;
  readonly xStart: number;
  readonly xEnd: number;
  readonly sillY: number;
  readonly glassBottomY: number;
  readonly transomBarY: number;
  readonly glassTopY: number;
  readonly transomPanes: number;
}

export interface Doorway3DSpec {
  readonly xStart: number;
  readonly xEnd: number;
  readonly bottomY: number;
  readonly transomBarY: number;
  readonly topY: number;
}

export const BACK_WALL_COLUMNS: readonly BackWallColumnSpec[] = [
  { id: 'col_far_left', xStart: -4.2, xEnd: -3.92 },
  { id: 'col_door_right', xStart: -2.84, xEnd: -2.56 },
  { id: 'col_center_left', xStart: -0.62, xEnd: -0.32 },
  { id: 'col_center_right', xStart: 1.7, xEnd: 2.02 },
  { id: 'col_far_right', xStart: 3.92, xEnd: 4.2 },
] as const;

export const DOORWAY_3D: Doorway3DSpec = {
  xStart: -3.92,
  xEnd: -2.84,
  bottomY: 0.02,
  transomBarY: 2.38,
  topY: 2.84,
};

export const WINDOW_BAYS_3D: readonly WindowBay3DSpec[] = [
  {
    id: 'bay_left',
    label: 'Left Window Bay',
    xStart: -2.56,
    xEnd: -0.62,
    sillY: 0.62,
    glassBottomY: 0.67,
    transomBarY: 2.28,
    glassTopY: 2.84,
    transomPanes: 4,
  },
  {
    id: 'bay_center',
    label: 'Center Window Bay',
    xStart: -0.32,
    xEnd: 1.7,
    sillY: 0.62,
    glassBottomY: 0.67,
    transomBarY: 2.28,
    glassTopY: 2.84,
    transomPanes: 4,
  },
  {
    id: 'bay_right',
    label: 'Right Window Bay',
    xStart: 2.02,
    xEnd: 3.92,
    sillY: 0.62,
    glassBottomY: 0.67,
    transomBarY: 2.28,
    glassTopY: 2.84,
    transomPanes: 4,
  },
] as const;

export const SIDE_WALL_STUD_ZS: readonly number[] = [0.68, 1.44, 2.32] as const;
export const SIDE_WALL_MID_RAIL_Y = 1.62;

export function getCameraFocalLengthPx(): number {
  const halfFovRad = ((ROOM_METRICS.fovDeg * Math.PI) / 180) * 0.5;
  return (LOGICAL_HEIGHT * 0.5) / Math.tan(halfFovRad);
}

export function projectWorldToLogical(p: Point3D): Point2D {
  const f = getCameraFocalLengthPx();
  const dz = Math.max(0.05, ROOM_METRICS.cameraZ - p.z);
  const xPx = ROOM_METRICS.vanishingPointLogical.x + (p.x / dz) * f;
  const yPx =
    ROOM_METRICS.vanishingPointLogical.y - ((p.y - ROOM_METRICS.eyeY) / dz) * f;
  return { x: xPx, y: yPx };
}

export function unprojectLogicalToHorizontalPlane(
  xPx: number,
  yPx: number,
  worldY = 0,
): Point3D {
  const f = getCameraFocalLengthPx();
  const dyPx = Math.max(8, yPx - ROOM_METRICS.vanishingPointLogical.y);
  const deltaY = ROOM_METRICS.eyeY - worldY;
  const dz = (deltaY * f) / dyPx;
  const z = ROOM_METRICS.cameraZ - dz;
  const x = ((xPx - ROOM_METRICS.vanishingPointLogical.x) * dz) / f;
  return { x, y: worldY, z };
}

export function logicalSizeToWorldAtZ(
  logicalWidthPx: number,
  logicalHeightPx: number,
  worldZ: number,
): { readonly width: number; readonly height: number } {
  const f = getCameraFocalLengthPx();
  const dz = Math.max(0.2, ROOM_METRICS.cameraZ - worldZ);
  const scale = dz / f;
  return {
    width: logicalWidthPx * scale,
    height: logicalHeightPx * scale,
  };
}

export type PrototypeTimeOfDay = 'midday' | 'golden_hour' | 'blue_hour' | 'night';
export type PrototypeDecorPreset = 'lived_in' | 'minimal';

export interface FinishOption {
  readonly id: string;
  readonly label: string;
  readonly url: string;
  readonly swatchHex: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly repeatX: number;
  readonly repeatY: number;
  readonly cabinetTintHex?: string;
}

export const WALL_FINISH_OPTIONS: readonly FinishOption[] = WALL_MATERIAL_LIST.map((m) => ({
  id: m.id,
  label: m.shortLabel,
  url: m.albedoUrl,
  swatchHex: m.swatchHex,
  roughness: m.roughness,
  metalness: m.metalness,
  repeatX: m.repeatU,
  repeatY: m.repeatV,
}));

export const FLOOR_FINISH_OPTIONS: readonly FinishOption[] = FLOOR_MATERIAL_LIST.map((m) => ({
  id: m.id,
  label: m.shortLabel,
  url: m.albedoUrl,
  swatchHex: m.swatchHex,
  roughness: m.roughness,
  metalness: m.metalness,
  repeatX: m.repeatU,
  repeatY: m.repeatV,
}));

export const COUNTER_FINISH_OPTIONS: readonly FinishOption[] = COUNTER_MATERIAL_LIST.map((m) => ({
  id: m.id,
  label: m.shortLabel,
  url: m.albedoUrl,
  swatchHex: m.swatchHex,
  roughness: m.roughness,
  metalness: m.metalness,
  repeatX: m.repeatU,
  repeatY: m.repeatV,
  cabinetTintHex: m.cabinetTintHex,
}));

export interface CurtainOption {
  readonly id: string;
  readonly label: string;
  readonly url: string | null;
  readonly mountStyle: 'none' | 'full_drapes' | 'cafe_half' | 'roman_blind';
}

export const CURTAIN_OPTIONS: readonly CurtainOption[] = [
  { id: 'none', label: 'Open Glass', url: null, mountStyle: 'none' },
  {
    id: 'window_sage_linen_curtains',
    label: 'Sage Linen Drapes',
    url: '/assets/restaurant/windows/window_sage_linen_curtains.png',
    mountStyle: 'full_drapes',
  },
  {
    id: 'window_lace_cafe_curtains',
    label: 'Lace Café Curtains',
    url: '/assets/restaurant/windows/window_lace_cafe_curtains.png',
    mountStyle: 'cafe_half',
  },
  {
    id: 'window_terracotta_gingham_curtains',
    label: 'Terracotta Gingham',
    url: '/assets/restaurant/windows/window_terracotta_gingham_curtains.png',
    mountStyle: 'cafe_half',
  },
  {
    id: 'window_bamboo_roman_blind',
    label: 'Bamboo Roman Blind',
    url: '/assets/restaurant/windows/window_bamboo_roman_blind.png',
    mountStyle: 'roman_blind',
  },
] as const;

export const EXTERIOR_PLATE_URLS: Readonly<Record<PrototypeTimeOfDay, string>> = {
  midday: '/assets/environment/exteriors/spring/world_spring_midday.png_64339ac8.jpg',
  golden_hour:
    '/assets/environment/exteriors/spring/world_spring_golden_hour.png_d33d7706.jpg',
  blue_hour:
    '/assets/environment/exteriors/spring/world_spring_blue_hour.png_bd5b4214.jpg',
  night: '/assets/environment/exteriors/spring/world_spring_night.png_9bfa9cdb.jpg',
};

export interface FloorFurniturePlacement {
  readonly id: string;
  readonly kind: 'table' | 'chair' | 'bench' | 'plant';
  readonly shadowKind: ShadowFootprintKind;
  readonly assetUrl: string;
  readonly runtimeCropPart?: 'bistro_table' | 'bistro_chair';
  readonly logicalX: number;
  readonly logicalFootY: number;
  readonly fitWidthPx: number;
  readonly fitHeightPx: number;
  readonly flipX?: boolean;
  readonly shadowRadiusX: number;
  readonly shadowRadiusZ: number;
  readonly livedInOnly?: boolean;
  /** Derived 3D floor position (y === 0). */
  readonly worldPos: Point3D;
}

function makeFloorPlacement(
  spec: Omit<FloorFurniturePlacement, 'worldPos'>,
): FloorFurniturePlacement {
  const pos = unprojectLogicalToHorizontalPlane(spec.logicalX, spec.logicalFootY, 0);
  return {
    ...spec,
    worldPos: pos,
  };
}

/**
 * Natural, lived-in Bengali café floor furniture grounded strictly on y = 0:
 * - Breaks repetitive identical bistro sets using Maple Row's curated furniture collection
 *   (marble round table + bentwood chairs, oak bistro table over jute rug, square walnut
 *   table + cane-back chairs, plus an upholstered banquette bench beneath the center bay)
 * - Strictly preserves the left doorway walk-in corridor (x < 370px completely open!)
 */
export const FLOOR_FURNITURE_PLACEMENTS: readonly FloorFurniturePlacement[] = [
  // Window Banquette Bench tucked warmly beneath Center Window Bay wainscoting
  makeFloorPlacement({
    id: 'bench_center_window',
    kind: 'bench',
    shadowKind: 'bench',
    assetUrl: '/assets/restaurant/furniture/benches/furniture_upholstered_window_bench.png',
    logicalX: 706,
    logicalFootY: 462,
    fitWidthPx: 186,
    fitHeightPx: 108,
    shadowRadiusX: 0.72,
    shadowRadiusZ: 0.28,
    livedInOnly: true,
  }),

  // Group 1 — Left Bay Round Marble Bistro Table + Curved Bentwood Chairs
  makeFloorPlacement({
    id: 'chair_left_l',
    kind: 'chair',
    shadowKind: 'chair',
    assetUrl: '/assets/restaurant/furniture/chairs/furniture_bentwood_chair.png',
    logicalX: 418,
    logicalFootY: 515,
    fitWidthPx: 72,
    fitHeightPx: 100,
    shadowRadiusX: 0.27,
    shadowRadiusZ: 0.23,
  }),
  makeFloorPlacement({
    id: 'chair_left_r',
    kind: 'chair',
    shadowKind: 'chair',
    assetUrl: '/assets/restaurant/furniture/chairs/furniture_bentwood_chair.png',
    logicalX: 556,
    logicalFootY: 521,
    fitWidthPx: 72,
    fitHeightPx: 100,
    flipX: true,
    shadowRadiusX: 0.27,
    shadowRadiusZ: 0.23,
  }),
  makeFloorPlacement({
    id: 'table_left',
    kind: 'table',
    shadowKind: 'table_round',
    assetUrl: '/assets/restaurant/furniture/tables/furniture_round_marble_table.png',
    logicalX: 486,
    logicalFootY: 520,
    fitWidthPx: 112,
    fitHeightPx: 118,
    shadowRadiusX: 0.44,
    shadowRadiusZ: 0.34,
  }),

  // Group 2 — Center-Front Warm Oak Bistro Table over Braided Jute Rug
  makeFloorPlacement({
    id: 'chair_center_l',
    kind: 'chair',
    shadowKind: 'chair',
    assetUrl: '/assets/restaurant/furniture/sets/furniture_bistro_default.png',
    runtimeCropPart: 'bistro_chair',
    logicalX: 650,
    logicalFootY: 547,
    fitWidthPx: 84,
    fitHeightPx: 116,
    shadowRadiusX: 0.31,
    shadowRadiusZ: 0.26,
  }),
  makeFloorPlacement({
    id: 'chair_center_r',
    kind: 'chair',
    shadowKind: 'chair',
    assetUrl: '/assets/restaurant/furniture/sets/furniture_bistro_default.png',
    runtimeCropPart: 'bistro_chair',
    logicalX: 818,
    logicalFootY: 551,
    fitWidthPx: 84,
    fitHeightPx: 116,
    flipX: true,
    shadowRadiusX: 0.31,
    shadowRadiusZ: 0.26,
  }),
  makeFloorPlacement({
    id: 'table_center',
    kind: 'table',
    shadowKind: 'table_round',
    assetUrl: '/assets/restaurant/furniture/sets/furniture_bistro_default.png',
    runtimeCropPart: 'bistro_table',
    logicalX: 734,
    logicalFootY: 553,
    fitWidthPx: 130,
    fitHeightPx: 136,
    shadowRadiusX: 0.5,
    shadowRadiusZ: 0.38,
  }),

  // Group 3 — Right Bay Square Dark Walnut Dining Table + Cane-Back Chairs
  makeFloorPlacement({
    id: 'chair_right_l',
    kind: 'chair',
    shadowKind: 'chair',
    assetUrl: '/assets/restaurant/furniture/chairs/furniture_cane_back_chair.png',
    logicalX: 912,
    logicalFootY: 508,
    fitWidthPx: 72,
    fitHeightPx: 98,
    shadowRadiusX: 0.27,
    shadowRadiusZ: 0.23,
  }),
  makeFloorPlacement({
    id: 'chair_right_r',
    kind: 'chair',
    shadowKind: 'chair',
    assetUrl: '/assets/restaurant/furniture/chairs/furniture_cane_back_chair.png',
    logicalX: 1052,
    logicalFootY: 513,
    fitWidthPx: 72,
    fitHeightPx: 98,
    flipX: true,
    shadowRadiusX: 0.27,
    shadowRadiusZ: 0.23,
  }),
  makeFloorPlacement({
    id: 'table_right',
    kind: 'table',
    shadowKind: 'table_square',
    assetUrl: '/assets/restaurant/furniture/tables/furniture_square_walnut_table.png',
    logicalX: 982,
    logicalFootY: 514,
    fitWidthPx: 118,
    fitHeightPx: 118,
    shadowRadiusX: 0.46,
    shadowRadiusZ: 0.36,
  }),

  // Right Corner Lush Monstera Planter
  makeFloorPlacement({
    id: 'plant_right_corner',
    kind: 'plant',
    shadowKind: 'plant',
    assetUrl: '/assets/restaurant/plants/plant_monstera_default.png',
    logicalX: 1172,
    logicalFootY: 536,
    fitWidthPx: 148,
    fitHeightPx: 178,
    shadowRadiusX: 0.46,
    shadowRadiusZ: 0.34,
  }),
] as const;

export interface AtlasPropPlacement {
  readonly id: string;
  readonly atlasUrl: string;
  readonly cellKey: string;
  readonly crop: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly localBounds: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  };
  readonly pos: Point3D;
  readonly rotY: number;
  readonly widthM: number;
  readonly heightM: number;
  readonly bottomAnchored: boolean;
  readonly livedInOnly: boolean;
}

const ATLAS_01 = '/assets/restaurant/atlases/deco_shop_upgrade_atlas_01.png';
const ATLAS_02 = '/assets/restaurant/atlases/deco_shop_upgrade_atlas_02.png';

const leftTablePos = FLOOR_FURNITURE_PLACEMENTS.find((f) => f.id === 'table_left')!.worldPos;
const centerTablePos = FLOOR_FURNITURE_PLACEMENTS.find((f) => f.id === 'table_center')!.worldPos;
const rightTablePos = FLOOR_FURNITURE_PLACEMENTS.find((f) => f.id === 'table_right')!.worldPos;

/**
 * Curated storytelling props extracted cleanly from Maple Row's existing approved atlases:
 * - Tabletop props grounded accurately on the dining tables
 * - Potted window sill botanicals & spice jars catching sunlit window light
 * - Framed Bengali thali art, botanical fern print, spice shelf & trailing ivy on walls
 */
export const LIVED_IN_ATLAS_PROPS: readonly AtlasPropPlacement[] = [
  // --- TABLETOP PROPS (grounded accurately onto the 3/4 painted tabletop surfaces) ---
  {
    id: 'tabletop_left_bud_vase',
    atlasUrl: ATLAS_02,
    cellKey: 'wildflower_bud_vase',
    crop: { x: 0, y: 256, width: 256, height: 256, localBounds: { x: 2, y: 26, width: 250, height: 228 } },
    pos: { x: leftTablePos.x - 0.11, y: 0.55, z: leftTablePos.z + 0.085 },
    rotY: 0,
    widthM: 0.19,
    heightM: 0.2,
    bottomAnchored: true,
    livedInOnly: true,
  },
  {
    id: 'tabletop_left_chai',
    atlasUrl: ATLAS_02,
    cellKey: 'chai_cup_and_saucer',
    crop: { x: 512, y: 256, width: 256, height: 256, localBounds: { x: 31, y: 59, width: 191, height: 165 } },
    pos: { x: leftTablePos.x + 0.13, y: 0.53, z: leftTablePos.z + 0.095 },
    rotY: 0,
    widthM: 0.17,
    heightM: 0.15,
    bottomAnchored: true,
    livedInOnly: true,
  },
  {
    id: 'tabletop_center_condiment_caddy',
    atlasUrl: ATLAS_02,
    cellKey: 'wooden_condiment_caddy',
    crop: { x: 0, y: 0, width: 256, height: 256, localBounds: { x: 38, y: 4, width: 190, height: 228 } },
    pos: { x: centerTablePos.x - 0.14, y: 0.54, z: centerTablePos.z + 0.085 },
    rotY: 0,
    widthM: 0.19,
    heightM: 0.21,
    bottomAnchored: true,
    livedInOnly: true,
  },
  {
    id: 'tabletop_center_fuchka_plate',
    atlasUrl: ATLAS_02,
    cellKey: 'fuchka_display_plate',
    crop: { x: 768, y: 256, width: 256, height: 256, localBounds: { x: 17, y: 11, width: 221, height: 209 } },
    pos: { x: centerTablePos.x + 0.12, y: 0.52, z: centerTablePos.z + 0.095 },
    rotY: 0,
    widthM: 0.24,
    heightM: 0.2,
    bottomAnchored: true,
    livedInOnly: true,
  },
  {
    id: 'tabletop_right_carafe',
    atlasUrl: ATLAS_02,
    cellKey: 'glass_water_carafe',
    crop: { x: 256, y: 0, width: 256, height: 256, localBounds: { x: 73, y: 34, width: 121, height: 205 } },
    pos: { x: rightTablePos.x - 0.12, y: 0.55, z: rightTablePos.z + 0.085 },
    rotY: 0,
    widthM: 0.16,
    heightM: 0.22,
    bottomAnchored: true,
    livedInOnly: true,
  },
  {
    id: 'tabletop_right_succulent',
    atlasUrl: ATLAS_02,
    cellKey: 'terracotta_succulent_pot',
    crop: { x: 256, y: 512, width: 256, height: 256, localBounds: { x: 13, y: 54, width: 182, height: 173 } },
    pos: { x: rightTablePos.x + 0.13, y: 0.54, z: rightTablePos.z + 0.095 },
    rotY: 0,
    widthM: 0.17,
    heightM: 0.16,
    bottomAnchored: true,
    livedInOnly: true,
  },

  // --- WINDOW SILL BOTANICALS & SPICE JARS (grounded on sunlit wooden sills y = 0.655) ---
  {
    id: 'sill_left_blossoms',
    atlasUrl: ATLAS_02,
    cellKey: 'potted_pink_blossoms',
    crop: { x: 512, y: 512, width: 256, height: 256, localBounds: { x: 48, y: 12, width: 160, height: 222 } },
    pos: { x: -2.18, y: 0.652, z: -0.02 },
    rotY: 0,
    widthM: 0.28,
    heightM: 0.36,
    bottomAnchored: true,
    livedInOnly: true,
  },
  {
    id: 'sill_center_spice_jars',
    atlasUrl: ATLAS_02,
    cellKey: 'corked_spice_jars_pair',
    crop: { x: 256, y: 256, width: 256, height: 256, localBounds: { x: 36, y: 67, width: 190, height: 157 } },
    pos: { x: 1.38, y: 0.652, z: -0.02 },
    rotY: 0,
    widthM: 0.28,
    heightM: 0.24,
    bottomAnchored: true,
    livedInOnly: true,
  },
  {
    id: 'sill_right_leafy_pot',
    atlasUrl: ATLAS_02,
    cellKey: 'painted_ceramic_leafy_pot',
    crop: { x: 768, y: 512, width: 256, height: 256, localBounds: { x: 39, y: 23, width: 173, height: 231 } },
    pos: { x: 2.34, y: 0.652, z: -0.02 },
    rotY: 0,
    widthM: 0.28,
    heightM: 0.36,
    bottomAnchored: true,
    livedInOnly: true,
  },

  // --- CURATED SIDE WALL STORYTELLING (flush on angled 3D walls!) ---
  {
    id: 'wall_right_thali_art',
    atlasUrl: ATLAS_01,
    cellKey: 'framed_thali_art',
    crop: { x: 256, y: 0, width: 256, height: 256, localBounds: { x: 11, y: 2, width: 243, height: 220 } },
    pos: { x: ROOM_METRICS.width / 2 - 0.035, y: 2.16, z: 1.98 },
    rotY: -Math.PI / 2,
    widthM: 0.66,
    heightM: 0.6,
    bottomAnchored: false,
    livedInOnly: true,
  },
  {
    id: 'wall_left_spice_shelf',
    atlasUrl: ATLAS_01,
    cellKey: 'spice_jar_wall_shelf',
    crop: { x: 512, y: 256, width: 256, height: 256, localBounds: { x: 12, y: 2, width: 236, height: 250 } },
    pos: { x: -ROOM_METRICS.width / 2 + 0.035, y: 2.08, z: 1.06 },
    rotY: Math.PI / 2,
    widthM: 0.66,
    heightM: 0.68,
    bottomAnchored: false,
    livedInOnly: true,
  },
  {
    id: 'wall_left_fern_print',
    atlasUrl: ATLAS_01,
    cellKey: 'framed_fern_print',
    crop: { x: 0, y: 0, width: 256, height: 256, localBounds: { x: 5, y: 2, width: 202, height: 226 } },
    pos: { x: -ROOM_METRICS.width / 2 + 0.035, y: 2.16, z: 1.94 },
    rotY: Math.PI / 2,
    widthM: 0.54,
    heightM: 0.62,
    bottomAnchored: false,
    livedInOnly: true,
  },
  {
    id: 'wall_left_trailing_ivy',
    atlasUrl: ATLAS_01,
    cellKey: 'wall_ivy_bracket',
    crop: { x: 0, y: 512, width: 256, height: 256, localBounds: { x: 2, y: 22, width: 219, height: 220 } },
    pos: { x: -ROOM_METRICS.width / 2 + 0.04, y: 2.52, z: 2.84 },
    rotY: Math.PI / 2,
    widthM: 0.56,
    heightM: 0.56,
    bottomAnchored: false,
    livedInOnly: true,
  },
] as const;

export interface CounterPropPlacement {
  readonly id: string;
  readonly assetUrl: string;
  readonly atlasCrop?: {
    readonly cellKey: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly localBounds: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  };
  readonly logicalX: number;
  readonly logicalBaseY: number;
  readonly fitWidthPx: number;
  readonly fitHeightPx: number;
  readonly shadowWidthM: number;
  readonly livedInOnly?: boolean;
  readonly worldPos: Point3D;
}

function makeCounterProp(
  spec: Omit<CounterPropPlacement, 'worldPos'>,
): CounterPropPlacement {
  const pos = unprojectLogicalToHorizontalPlane(
    spec.logicalX,
    spec.logicalBaseY,
    ROOM_METRICS.counter.topY,
  );
  return {
    ...spec,
    worldPos: pos,
  };
}

/**
 * Foreground counter props grounded strictly on y = counter.topY (0.88m).
 * Keeps the central serving worktop (x = 470..990) 100% open for fuchka plates!
 */
export const COUNTER_PROP_PLACEMENTS: readonly CounterPropPlacement[] = [
  makeCounterProp({
    id: 'pos_register',
    assetUrl: '/assets/counter/prop_pos_register.png',
    logicalX: 108,
    logicalBaseY: 626,
    fitWidthPx: 146,
    fitHeightPx: 146,
    shadowWidthM: 0.26,
  }),
  makeCounterProp({
    id: 'tip_jar',
    assetUrl: '/assets/counter/prop_tip_jar.png',
    logicalX: 416,
    logicalBaseY: 622,
    fitWidthPx: 72,
    fitHeightPx: 90,
    shadowWidthM: 0.12,
  }),
  makeCounterProp({
    id: 'counter_napkin_holder',
    assetUrl: ATLAS_02,
    atlasCrop: {
      cellKey: 'ceramic_napkin_holder',
      x: 768,
      y: 0,
      width: 256,
      height: 256,
      localBounds: { x: 32, y: 52, width: 206, height: 192 },
    },
    logicalX: 1044,
    logicalBaseY: 622,
    fitWidthPx: 64,
    fitHeightPx: 62,
    shadowWidthM: 0.11,
    livedInOnly: true,
  }),
  makeCounterProp({
    id: 'spice_caddy',
    assetUrl: '/assets/counter/prop_spice_caddy.png',
    logicalX: 1170,
    logicalBaseY: 622,
    fitWidthPx: 138,
    fitHeightPx: 130,
    shadowWidthM: 0.24,
  }),
] as const;

export interface PendantPlacement {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly cordTopY: number;
  readonly shadeCenterY: number;
  readonly widthM: number;
  readonly heightM: number;
}

export const PENDANT_PLACEMENTS: readonly PendantPlacement[] = [
  {
    id: 'pendant_left',
    x: -1.59,
    z: 1.55,
    cordTopY: 3.36,
    shadeCenterY: 2.54,
    widthM: 0.62,
    heightM: 0.7,
  },
  {
    id: 'pendant_center',
    x: 0.69,
    z: 1.85,
    cordTopY: 3.36,
    shadeCenterY: 2.44,
    widthM: 0.64,
    heightM: 0.72,
  },
  {
    id: 'pendant_right',
    x: 2.97,
    z: 1.55,
    cordTopY: 3.36,
    shadeCenterY: 2.54,
    widthM: 0.62,
    heightM: 0.7,
  },
] as const;

export function computeFittedStageRect(
  viewportWidth: number,
  viewportHeight: number,
  reservedBottomPx = 0,
): { readonly width: number; readonly height: number } {
  const availW = Math.max(160, viewportWidth);
  const availH = Math.max(120, viewportHeight - reservedBottomPx);
  const targetAspect = LOGICAL_WIDTH / LOGICAL_HEIGHT;
  if (availW / availH >= targetAspect) {
    const h = Math.floor(availH);
    return { width: Math.floor(h * targetAspect), height: h };
  }
  const w = Math.floor(availW);
  return { width: w, height: Math.floor(w / targetAspect) };
}
