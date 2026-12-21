import type {
  AnchorCategoryId,
  AnchorDef,
  CustomizationCategoryId,
  CustomizationSurfaceType,
  CustomizationTarget,
  Point2D,
  RestaurantLayoutData,
  SurfaceRegionDef,
} from './customizationTypes';
import { getCatalogItemById } from './restaurantCatalog';

/**
 * Exact measured vertical framing transform for `interior_shell_master.png`
 * (native 2720x1530 -> logical 1280x720 at exact 16:9 scale 0.470588235).
 * Shifting the room shell upward by SHELL_OFFSET_Y = -108 reveals 144px of
 * perspective dining floor (y = 468..612) cleanly above the foreground counter
 * slab (y = 544..636) while framing ceiling timber beams at y = 0..124 and
 * all 3 storefront window bays + doorway at y = 124..392.
 */
export const SHELL_NATIVE_WIDTH = 2720;
export const SHELL_NATIVE_HEIGHT = 1530;
export const SHELL_LOGICAL_WIDTH = 1280;
export const SHELL_LOGICAL_HEIGHT = 720;
export const SHELL_OFFSET_Y = -108;

/** Foreground oak counter slab logical bounds (aligned cleanly below dining floor). */
export const COUNTER_SLAB_TOP_Y = 544;
export const COUNTER_SLAB_FRONT_LIP_Y = 636;
export const COUNTER_SLAB_HEIGHT = 218; // cropped 2720x463 -> 1280x218

/**
 * Exact measured window & door bay rects in 1280x720 logical coordinates
 * (derived from alpha=0 pixel scan of interior_shell_master.png shifted by SHELL_OFFSET_Y).
 */
export const MEASURED_WINDOW_BAYS = {
  door: { x: 198, y: 125, width: 96, height: 307 },
  bayLeft: { x: 380, y: 131, width: 187, height: 260 },
  bayCenter: { x: 623, y: 131, width: 200, height: 260 },
  bayRight: { x: 885, y: 131, width: 184, height: 260 },
} as const;

/**
 * Protected gameplay zone (customer doorway walk-in, standing spot at x=272,
 * and plate handoff zone). Floor furniture, plants, and rugs stay clear of this area.
 */
export const CUSTOMER_ROUTE_CLEARANCE_RECT = {
  x: 156,
  y: 200,
  width: 248,
  height: 344,
} as const;

/**
 * Clickable polygons for global customizable surfaces (walls, flooring, counter)
 * in 1280x720 logical coordinates. Evaluated AFTER specific object anchors so
 * tapping an object always selects that object first.
 */
export const SURFACE_REGIONS: readonly SurfaceRegionDef[] = [
  {
    surface: 'counter',
    category: 'counter',
    label: 'Serving Counter',
    focusPoint: { x: 640, y: 604 },
    polygons: [
      [
        { x: 0, y: 544 },
        { x: 1280, y: 544 },
        { x: 1280, y: 720 },
        { x: 0, y: 720 },
      ],
    ],
  },
  {
    surface: 'floor',
    category: 'flooring',
    label: 'Dining Room Floor',
    focusPoint: { x: 660, y: 506 },
    polygons: [
      [
        { x: 112, y: 468 },
        { x: 1168, y: 468 },
        { x: 1280, y: 544 },
        { x: 0, y: 544 },
      ],
    ],
  },
  {
    surface: 'wall',
    category: 'walls',
    label: 'Dining Room Walls',
    focusPoint: { x: 1185, y: 270 },
    polygons: [
      // Left plaster wall
      [
        { x: 0, y: 40 },
        { x: 174, y: 108 },
        { x: 174, y: 468 },
        { x: 0, y: 516 },
      ],
      // Right plaster wall
      [
        { x: 1110, y: 108 },
        { x: 1280, y: 40 },
        { x: 1280, y: 516 },
        { x: 1110, y: 468 },
      ],
      // Upper back wall plaster spandrels above door & window bays
      [
        { x: 174, y: 74 },
        { x: 1110, y: 74 },
        { x: 1110, y: 132 },
        { x: 174, y: 132 },
      ],
    ],
  },
] as const;

/**
 * Data-driven object anchor registry covering every independent customisation slot.
 * Depth layering convention in RestaurantBackdrop:
 *   1   Exterior Maple Row scenery
 *   2   Window glass sheen overlay
 *   3   Interior shell master
 *   4   Masked wall finish overlay
 *   5   Masked floor finish overlay
 *   6   Floor rugs & flat floor textiles
 *   7   Window treatments (fitted inside bay frames)
 *   8   Wall decor & wall sconces
 *   9   Window seating (bench / console) & back dining chairs
 *   10  Main dining tables & bistro sets
 *   11  Tabletop decorations (parented to tables)
 *   12  Floor plants & standing floor decor
 *   14  Ceiling pendant lights + gentle warm glows
 *   15  Seasonal beam garlands
 *   16  Dusk ambient tint
 *   20  CustomerSprite (hidden during decoration mode)
 *   30  Foreground counter slab + masked counter finish
 */
export const RESTAURANT_ANCHORS: readonly AnchorDef[] = [
  // ---- WINDOW BAYS (3 independent window treatment anchors) ----
  {
    id: 'window_bay_left',
    label: 'Left Window Bay',
    category: 'windows',
    allowedCategories: ['windows'],
    x: 473,
    y: 244,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 192,
    fitHeight: 242,
    hitWidth: 184,
    hitHeight: 220,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 7,
    clearanceZone: 'Left bay window glass opening',
    defaultItemId: null,
  },
  {
    id: 'window_bay_center',
    label: 'Center Window Bay',
    category: 'windows',
    allowedCategories: ['windows'],
    x: 723,
    y: 244,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 204,
    fitHeight: 242,
    hitWidth: 196,
    hitHeight: 220,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 7,
    clearanceZone: 'Center bay window glass opening',
    defaultItemId: null,
  },
  {
    id: 'window_bay_right',
    label: 'Right Window Bay',
    category: 'windows',
    allowedCategories: ['windows'],
    x: 977,
    y: 244,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 190,
    fitHeight: 242,
    hitWidth: 182,
    hitHeight: 220,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 7,
    clearanceZone: 'Right bay window glass opening',
    defaultItemId: null,
  },

  // ---- SEASONAL GARLANDS (3 independent beam/window-top mounts) ----
  {
    id: 'seasonal_bay_left',
    label: 'Left Window Beam',
    category: 'seasonal',
    allowedCategories: ['seasonal'],
    x: 473,
    y: 108,
    originX: 0.5,
    originY: 0.25,
    fitWidth: 204,
    fitHeight: 96,
    hitWidth: 168,
    hitHeight: 54,
    hitOffsetY: 16,
    rotationDeg: 0,
    depth: 13.5,
    clearanceZone: 'Upper lintel above left window bay',
    defaultItemId: null,
  },
  {
    id: 'seasonal_bay_center',
    label: 'Center Window Beam',
    category: 'seasonal',
    allowedCategories: ['seasonal'],
    x: 723,
    y: 108,
    originX: 0.5,
    originY: 0.25,
    fitWidth: 214,
    fitHeight: 96,
    hitWidth: 178,
    hitHeight: 54,
    hitOffsetY: 16,
    rotationDeg: 0,
    depth: 13.5,
    clearanceZone: 'Upper lintel above center window bay',
    defaultItemId: null,
  },
  {
    id: 'seasonal_bay_right',
    label: 'Right Window Beam',
    category: 'seasonal',
    allowedCategories: ['seasonal'],
    x: 977,
    y: 108,
    originX: 0.5,
    originY: 0.25,
    fitWidth: 204,
    fitHeight: 96,
    hitWidth: 168,
    hitHeight: 54,
    hitOffsetY: 16,
    rotationDeg: 0,
    depth: 13.5,
    clearanceZone: 'Upper lintel above right window bay',
    defaultItemId: null,
  },

  // ---- CEILING PENDANT LIGHTS (3 independent timber-beam mounts) ----
  {
    id: 'ceiling_light_left',
    label: 'Left Ceiling Pendant',
    category: 'ceiling_lights',
    allowedCategories: ['ceiling_lights'],
    x: 473,
    y: 52,
    originX: 0.5,
    originY: 0.08,
    fitWidth: 112,
    fitHeight: 132,
    hitWidth: 88,
    hitHeight: 108,
    hitOffsetY: 50,
    rotationDeg: 0,
    depth: 14,
    clearanceZone: 'Timber ceiling beam above left bay (above customer line)',
    defaultItemId: 'pendant_lamps_terracotta_default',
  },
  {
    id: 'ceiling_light_center',
    label: 'Center Ceiling Pendant',
    category: 'ceiling_lights',
    allowedCategories: ['ceiling_lights'],
    x: 723,
    y: 44,
    originX: 0.5,
    originY: 0.08,
    fitWidth: 122,
    fitHeight: 142,
    hitWidth: 96,
    hitHeight: 116,
    hitOffsetY: 54,
    rotationDeg: 0,
    depth: 14,
    clearanceZone: 'Central timber beam',
    defaultItemId: 'pendant_lamps_terracotta_default',
  },
  {
    id: 'ceiling_light_right',
    label: 'Right Ceiling Pendant',
    category: 'ceiling_lights',
    allowedCategories: ['ceiling_lights'],
    x: 977,
    y: 52,
    originX: 0.5,
    originY: 0.08,
    fitWidth: 112,
    fitHeight: 132,
    hitWidth: 88,
    hitHeight: 108,
    hitOffsetY: 50,
    rotationDeg: 0,
    depth: 14,
    clearanceZone: 'Timber ceiling beam above right bay',
    defaultItemId: 'pendant_lamps_terracotta_default',
  },

  // ---- WALL SCONCES (2 independent side plaster mounts) ----
  {
    id: 'wall_sconce_left',
    label: 'Left Wall Sconce',
    category: 'wall_lights',
    allowedCategories: ['wall_lights'],
    x: 112,
    y: 238,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 74,
    fitHeight: 88,
    hitWidth: 72,
    hitHeight: 84,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8.5,
    clearanceZone: 'Left side plaster panel',
    defaultItemId: null,
  },
  {
    id: 'wall_sconce_right',
    label: 'Right Wall Sconce',
    category: 'wall_lights',
    allowedCategories: ['wall_lights'],
    x: 1138,
    y: 238,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 74,
    fitHeight: 88,
    hitWidth: 72,
    hitHeight: 84,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8.5,
    flipX: true,
    clearanceZone: 'Right side plaster panel',
    defaultItemId: null,
  },

  // ---- WALL DECORATIONS (4 plaster-safe wall mounts) ----
  {
    id: 'wall_art_right_main',
    label: 'Right Wall Feature',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 1216,
    y: 282,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 116,
    fitHeight: 132,
    hitWidth: 108,
    hitHeight: 124,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8,
    clearanceZone: 'Right main plaster wall bay',
    defaultItemId: 'wall_chalkboard_menu_default',
  },
  {
    id: 'wall_art_left_upper',
    label: 'Left Wall Display',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 52,
    y: 256,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 88,
    fitHeight: 108,
    hitWidth: 82,
    hitHeight: 104,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8,
    clearanceZone: 'Left upper plaster wall panel',
    defaultItemId: null,
  },
  {
    id: 'wall_art_center_spandrel',
    label: 'Back Wall Sign Mount',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 595,
    y: 236,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 68,
    fitHeight: 84,
    hitWidth: 62,
    hitHeight: 82,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8,
    clearanceZone: 'Center-left architectural pillar mount',
    defaultItemId: null,
  },
  {
    id: 'wall_art_right_pillar',
    label: 'Right Pillar Accent',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 855,
    y: 236,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 68,
    fitHeight: 84,
    hitWidth: 62,
    hitHeight: 82,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8,
    clearanceZone: 'Center-right architectural pillar mount',
    defaultItemId: null,
  },

  // ---- FLOOR DECOR / RUGS (2 clear dining floor anchors) ----
  {
    id: 'rug_dining_center',
    label: 'Center Dining Rug',
    category: 'floor_decor',
    allowedCategories: ['floor_decor'],
    x: 686,
    y: 526,
    originX: 0.5,
    originY: 0.55,
    fitWidth: 264,
    fitHeight: 102,
    hitWidth: 210,
    hitHeight: 68,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 6,
    clearanceZone: 'Center floor beneath center bistro table (clear of doorway)',
    defaultItemId: 'rug_jute_default',
  },
  {
    id: 'rug_dining_right',
    label: 'Right Floor Accent',
    category: 'floor_decor',
    allowedCategories: ['floor_decor'],
    x: 988,
    y: 524,
    originX: 0.5,
    originY: 0.55,
    fitWidth: 190,
    fitHeight: 90,
    hitWidth: 152,
    hitHeight: 64,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 6,
    clearanceZone: 'Right dining floor zone',
    defaultItemId: null,
  },

  // ---- WINDOW BENCH / CONSOLE SEATING ----
  {
    id: 'window_bench_center',
    label: 'Center Window Seating',
    category: 'benches',
    allowedCategories: ['benches'],
    x: 723,
    y: 484,
    originX: 0.5,
    originY: 0.92,
    fitWidth: 196,
    fitHeight: 126,
    hitWidth: 172,
    hitHeight: 88,
    hitOffsetY: -44,
    rotationDeg: 0,
    depth: 9,
    clearanceZone: 'Flush against center window bay wainscoting',
    defaultItemId: null,
  },

  // ---- FURNITURE — TABLES & INDEPENDENT CHAIRS ----
  {
    id: 'chair_center_left',
    label: 'Center Table Left Chair',
    category: 'chairs',
    allowedCategories: ['chairs'],
    x: 598,
    y: 530,
    originX: 0.5,
    originY: 0.92,
    fitWidth: 102,
    fitHeight: 122,
    hitWidth: 74,
    hitHeight: 96,
    hitOffsetY: -48,
    rotationDeg: 0,
    depth: 9.4,
    parentAnchorId: 'dining_center_set',
    parentOffsetX: -88,
    parentOffsetY: 0,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Flanks center table on left (east of customer aisle)',
    defaultItemId: null,
  },
  {
    id: 'chair_center_right',
    label: 'Center Table Right Chair',
    category: 'chairs',
    allowedCategories: ['chairs'],
    x: 774,
    y: 530,
    originX: 0.5,
    originY: 0.92,
    fitWidth: 102,
    fitHeight: 122,
    hitWidth: 74,
    hitHeight: 96,
    hitOffsetY: -48,
    rotationDeg: 0,
    depth: 9.4,
    flipX: true,
    parentAnchorId: 'dining_center_set',
    parentOffsetX: 88,
    parentOffsetY: 0,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Flanks center table on right',
    defaultItemId: null,
  },
  {
    id: 'dining_center_set',
    label: 'Center Dining Table',
    category: 'tables',
    allowedCategories: ['tables'],
    x: 686,
    y: 532,
    originX: 0.5,
    originY: 0.9,
    fitWidth: 236,
    fitHeight: 156,
    hitWidth: 146,
    hitHeight: 102,
    hitOffsetY: -54,
    rotationDeg: 0,
    depth: 10,
    clearanceZone: 'Primary center dining floor clear of doorway & counter lip',
    defaultItemId: 'furniture_bistro_default',
  },
  {
    id: 'chair_right_left',
    label: 'Right Table Left Chair',
    category: 'chairs',
    allowedCategories: ['chairs'],
    x: 904,
    y: 524,
    originX: 0.5,
    originY: 0.92,
    fitWidth: 96,
    fitHeight: 116,
    hitWidth: 72,
    hitHeight: 92,
    hitOffsetY: -46,
    rotationDeg: 0,
    depth: 9.3,
    parentAnchorId: 'dining_right_table',
    parentOffsetX: -80,
    parentOffsetY: 0,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Flanks right table on left',
    defaultItemId: null,
  },
  {
    id: 'chair_right_right',
    label: 'Right Table Right Chair',
    category: 'chairs',
    allowedCategories: ['chairs'],
    x: 1064,
    y: 524,
    originX: 0.5,
    originY: 0.92,
    fitWidth: 96,
    fitHeight: 116,
    hitWidth: 72,
    hitHeight: 92,
    hitOffsetY: -46,
    rotationDeg: 0,
    depth: 9.3,
    flipX: true,
    parentAnchorId: 'dining_right_table',
    parentOffsetX: 80,
    parentOffsetY: 0,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Flanks right table on right',
    defaultItemId: null,
  },
  {
    id: 'dining_right_table',
    label: 'Right Window Table',
    category: 'tables',
    allowedCategories: ['tables'],
    x: 984,
    y: 526,
    originX: 0.5,
    originY: 0.9,
    fitWidth: 204,
    fitHeight: 142,
    hitWidth: 136,
    hitHeight: 96,
    hitOffsetY: -50,
    rotationDeg: 0,
    depth: 10,
    clearanceZone: 'Right bay dining floor clear of right corner plant',
    defaultItemId: null,
  },

  // ---- TABLETOP DECORATIONS (4 anchors parented to tables, max 2 per table) ----
  {
    id: 'tabletop_center_left',
    label: 'Center Table Accent (Left)',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    x: 664,
    y: 452,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 48,
    fitHeight: 48,
    hitWidth: 46,
    hitHeight: 46,
    hitOffsetY: -18,
    rotationDeg: 0,
    depth: 11,
    parentAnchorId: 'dining_center_set',
    parentOffsetX: -22,
    parentOffsetY: -80,
    clearanceZone: 'Parented to Center Dining Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_center_right',
    label: 'Center Table Accent (Right)',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    x: 710,
    y: 452,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 48,
    fitHeight: 48,
    hitWidth: 46,
    hitHeight: 46,
    hitOffsetY: -18,
    rotationDeg: 0,
    depth: 11,
    parentAnchorId: 'dining_center_set',
    parentOffsetX: 24,
    parentOffsetY: -80,
    clearanceZone: 'Parented to Center Dining Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_right_left',
    label: 'Right Table Accent (Left)',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    x: 964,
    y: 452,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 46,
    fitHeight: 46,
    hitWidth: 44,
    hitHeight: 44,
    hitOffsetY: -18,
    rotationDeg: 0,
    depth: 11,
    parentAnchorId: 'dining_right_table',
    parentOffsetX: -20,
    parentOffsetY: -74,
    clearanceZone: 'Parented to Right Window Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_right_right',
    label: 'Right Table Accent (Right)',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    x: 1006,
    y: 452,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 46,
    fitHeight: 46,
    hitWidth: 44,
    hitHeight: 44,
    hitOffsetY: -18,
    rotationDeg: 0,
    depth: 11,
    parentAnchorId: 'dining_right_table',
    parentOffsetX: 22,
    parentOffsetY: -74,
    clearanceZone: 'Parented to Right Window Table surface',
    defaultItemId: null,
  },

  // ---- FLOOR PLANTS (3 clear corner / pillar floor anchors) ----
  {
    id: 'plant_right_corner',
    label: 'Right Corner Planter',
    category: 'plants',
    allowedCategories: ['plants'],
    x: 1168,
    y: 526,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 154,
    fitHeight: 184,
    hitWidth: 112,
    hitHeight: 150,
    hitOffsetY: -72,
    rotationDeg: 0,
    depth: 12,
    clearanceZone: 'Far-right corner clear of window & chalkboard',
    defaultItemId: 'plant_monstera_default',
  },
  {
    id: 'plant_left_corner',
    label: 'Left Corner Planter',
    category: 'plants',
    allowedCategories: ['plants'],
    x: 86,
    y: 524,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 146,
    fitHeight: 176,
    hitWidth: 108,
    hitHeight: 146,
    hitOffsetY: -70,
    rotationDeg: 0,
    depth: 12,
    clearanceZone: 'Far-left wall corner west of doorway aisle',
    defaultItemId: null,
  },
  {
    id: 'plant_window_pillar',
    label: 'Window Pillar Planter',
    category: 'plants',
    allowedCategories: ['plants'],
    x: 472,
    y: 500,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 118,
    fitHeight: 146,
    hitWidth: 88,
    hitHeight: 120,
    hitOffsetY: -56,
    rotationDeg: 0,
    depth: 11.5,
    clearanceZone: 'Tucked beside left bay window bench east of doorway',
    defaultItemId: null,
  },
] as const;

export const RESTAURANT_ANCHORS_BY_ID: Readonly<Record<string, AnchorDef>> =
  Object.fromEntries(RESTAURANT_ANCHORS.map((a) => [a.id, a]));

export const SURFACE_REGIONS_BY_TYPE: Readonly<
  Record<CustomizationSurfaceType, SurfaceRegionDef>
> = Object.fromEntries(
  SURFACE_REGIONS.map((s) => [s.surface, s]),
) as Record<CustomizationSurfaceType, SurfaceRegionDef>;

export function getAnchorById(anchorId: string): AnchorDef | null {
  return RESTAURANT_ANCHORS_BY_ID[anchorId] ?? null;
}

export function getAnchorsForCategory(
  category: AnchorCategoryId,
): readonly AnchorDef[] {
  return RESTAURANT_ANCHORS.filter((a) => a.allowedCategories.includes(category));
}

export function isAnchorActiveInLayout(
  anchorId: string,
  layout: RestaurantLayoutData,
): boolean {
  const anchor = RESTAURANT_ANCHORS_BY_ID[anchorId];
  if (!anchor) return false;
  if (!anchor.parentAnchorId) return true;

  const parentItemId = layout.anchors[anchor.parentAnchorId] ?? null;
  if (!parentItemId) {
    // Tabletop decorations & flanking chairs require their parent table to exist
    return false;
  }

  if (anchor.hiddenByParentCompoundSet) {
    const parentItem = getCatalogItemById(parentItemId);
    if (parentItem?.isCompoundSet) {
      return false;
    }
  }
  return true;
}

export function resolveAnchorWorldPosition(
  anchor: AnchorDef,
): { readonly x: number; readonly y: number } {
  if (!anchor.parentAnchorId) {
    return { x: anchor.x, y: anchor.y };
  }
  const parent = RESTAURANT_ANCHORS_BY_ID[anchor.parentAnchorId];
  if (!parent) {
    return { x: anchor.x, y: anchor.y };
  }
  return {
    x: parent.x + (anchor.parentOffsetX ?? 0),
    y: parent.y + (anchor.parentOffsetY ?? 0),
  };
}

export function canPlaceItemOnTarget(
  itemId: string,
  target: CustomizationTarget,
  layout?: RestaurantLayoutData,
): boolean {
  const item = getCatalogItemById(itemId);
  if (!item) return false;

  if (target.kind === 'surface') {
    return item.surfaceType === target.surface;
  }

  const anchor = RESTAURANT_ANCHORS_BY_ID[target.anchorId];
  if (!anchor) return false;
  if (layout && !isAnchorActiveInLayout(anchor.id, layout)) {
    return false;
  }
  return item.compatibleCategories.some((cat) =>
    anchor.allowedCategories.includes(cat),
  );
}

export function getCategoryForTarget(
  target: CustomizationTarget,
): CustomizationCategoryId | null {
  if (target.kind === 'surface') {
    return SURFACE_REGIONS_BY_TYPE[target.surface].category;
  }
  return RESTAURANT_ANCHORS_BY_ID[target.anchorId]?.category ?? null;
}

export function getDefaultTargetForCategory(
  category: CustomizationCategoryId,
  layout: RestaurantLayoutData,
): CustomizationTarget {
  if (category === 'walls') return { kind: 'surface', surface: 'wall' };
  if (category === 'flooring') return { kind: 'surface', surface: 'floor' };
  if (category === 'counter') return { kind: 'surface', surface: 'counter' };

  const candidates = getAnchorsForCategory(category);
  const active = candidates.filter((a) => isAnchorActiveInLayout(a.id, layout));
  const pool = active.length > 0 ? active : candidates;
  const preferred =
    pool.find((a) => layout.anchors[a.id]) ?? pool[0] ?? RESTAURANT_ANCHORS[0]!;
  return { kind: 'anchor', anchorId: preferred.id };
}

export function isPointInPolygon(
  x: number,
  y: number,
  polygon: readonly Point2D[],
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]!.x;
    const yi = polygon[i]!.y;
    const xj = polygon[j]!.x;
    const yj = polygon[j]!.y;
    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Contextual hit-test in 1280x720 logical coordinates.
 * Checks active anchors in front-to-back depth order first, then falls back
 * to global surface regions (counter -> floor -> walls).
 */
export function findCustomizationTargetAtPoint(
  x: number,
  y: number,
  layout: RestaurantLayoutData,
  options?: { readonly includeEmptyAnchors?: boolean },
): CustomizationTarget | null {
  const includeEmpty = options?.includeEmptyAnchors ?? true;

  const sortedAnchors = [...RESTAURANT_ANCHORS].sort((a, b) => {
    // Prefer occupied anchors slightly over empty anchors at the exact same spot,
    // and higher-depth foreground anchors over deeper anchors.
    const aOcc = layout.anchors[a.id] ? 1 : 0;
    const bOcc = layout.anchors[b.id] ? 1 : 0;
    if (b.depth !== a.depth) return b.depth - a.depth;
    return bOcc - aOcc;
  });

  for (const anchor of sortedAnchors) {
    if (!isAnchorActiveInLayout(anchor.id, layout)) continue;
    const isOccupied = Boolean(layout.anchors[anchor.id]);
    if (!includeEmpty && !isOccupied) continue;

    const pos = resolveAnchorWorldPosition(anchor);
    const hitCenterY = pos.y + anchor.hitOffsetY;
    const halfW = (isOccupied ? anchor.hitWidth : Math.min(anchor.hitWidth, 56)) / 2;
    const halfH = (isOccupied ? anchor.hitHeight : Math.min(anchor.hitHeight, 56)) / 2;

    if (
      x >= pos.x - halfW &&
      x <= pos.x + halfW &&
      y >= hitCenterY - halfH &&
      y <= hitCenterY + halfH
    ) {
      return { kind: 'anchor', anchorId: anchor.id };
    }
  }

  for (const region of SURFACE_REGIONS) {
    for (const poly of region.polygons) {
      if (isPointInPolygon(x, y, poly)) {
        return { kind: 'surface', surface: region.surface };
      }
    }
  }

  return null;
}
