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
import { RENDER_BANDS } from './renderBands';
import { getCatalogItemById } from './restaurantCatalog';
import { MEASURED_VANISHING_POINT } from './wallGeometry';

/**
 * Exact measured vertical framing transform for `interior_shell_master.png`
 * (native 2720x1530 -> logical 1280x720 at exact 16:9 scale 0.470588235).
 * Shifting the room shell upward by SHELL_OFFSET_Y = -126 reveals a generous
 * 114px+ perspective dining floor (y = 452..566+) cleanly above the full-width
 * continuous foreground counter (y = 566..670) and watercolor wood cabinet front
 * (y = 654..720), while framing the timber ceiling beams and all 3 storefront
 * window bays + doorway cleanly.
 */
export const SHELL_NATIVE_WIDTH = 2720;
export const SHELL_NATIVE_HEIGHT = 1530;
export const SHELL_LOGICAL_WIDTH = 1280;
export const SHELL_LOGICAL_HEIGHT = 720;
export const SHELL_OFFSET_Y = -126;

/**
 * True measured 1-point perspective vanishing point of `interior_shell_master.png`
 * in UNSHIFTED 1280x720 coordinates (measured from left & right diagonal baseboards).
 */
export const SHELL_VANISHING_POINT_UNSHIFTED = MEASURED_VANISHING_POINT;

/**
 * Full-width continuous foreground oak service counter (edge-to-edge 0..1280)
 * plus illustrated watercolor cabinet front face below the front lip.
 */
export const COUNTER_SLAB_TOP_Y = 566;
export const COUNTER_SLAB_FRONT_LIP_Y = 654;
export const COUNTER_SLAB_HEIGHT = 104;
export const COUNTER_CABINET_TOP_Y = 652;
export const COUNTER_CABINET_HEIGHT = 68;

/**
 * Exact measured window & door bay rects in 1280x720 logical coordinates
 * (derived from alpha=0 pixel scan of interior_shell_master.png shifted by SHELL_OFFSET_Y = -126).
 */
export const MEASURED_WINDOW_BAYS = {
  door: { x: 198, y: 108, width: 96, height: 306 },
  bayLeft: { x: 380, y: 114, width: 187, height: 259 },
  bayCenter: { x: 624, y: 114, width: 198, height: 259 },
  bayRight: { x: 884, y: 114, width: 184, height: 259 },
} as const;

export const WINDOW_BAY_ANCHOR_IDS = [
  'window_bay_left',
  'window_bay_center',
  'window_bay_right',
] as const;

export type WindowBayAnchorId = (typeof WINDOW_BAY_ANCHOR_IDS)[number];

export const WINDOW_BAY_RECT_BY_ANCHOR_ID: Readonly<
  Record<
    WindowBayAnchorId,
    { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  >
> = {
  window_bay_left: MEASURED_WINDOW_BAYS.bayLeft,
  window_bay_center: MEASURED_WINDOW_BAYS.bayCenter,
  window_bay_right: MEASURED_WINDOW_BAYS.bayRight,
};

/**
 * Protected gameplay zone (customer doorway walk-in, standing spot at x=272,
 * and plate handoff corridor). Floor furniture, chairs, plants, and rugs stay strictly clear.
 */
export const CUSTOMER_ROUTE_CLEARANCE_RECT = {
  x: 156,
  y: 180,
  width: 210,
  height: 386,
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
    focusPoint: { x: 640, y: 626 },
    polygons: [
      [
        { x: 0, y: COUNTER_SLAB_TOP_Y },
        { x: 1280, y: COUNTER_SLAB_TOP_Y },
        { x: 1280, y: 720 },
        { x: 0, y: 720 },
      ],
    ],
  },
  {
    surface: 'floor',
    category: 'flooring',
    label: 'Dining Room Floor',
    focusPoint: { x: 660, y: 504 },
    polygons: [
      [
        { x: 138, y: 452 },
        { x: 1142, y: 452 },
        { x: 1280, y: 502 },
        { x: 1280, y: COUNTER_SLAB_TOP_Y },
        { x: 0, y: COUNTER_SLAB_TOP_Y },
        { x: 0, y: 502 },
      ],
    ],
  },
  {
    surface: 'wall',
    category: 'walls',
    label: 'Dining Room Walls',
    focusPoint: { x: 1192, y: 256 },
    polygons: [
      // Left plaster wall
      [
        { x: 0, y: 12 },
        { x: 144, y: 66 },
        { x: 144, y: 454 },
        { x: 0, y: 500 },
      ],
      // Right plaster wall
      [
        { x: 1136, y: 66 },
        { x: 1280, y: 12 },
        { x: 1280, y: 500 },
        { x: 1136, y: 454 },
      ],
      // Upper back wall plaster spandrels above door & window bays
      [
        { x: 174, y: 54 },
        { x: 1106, y: 54 },
        { x: 1106, y: 114 },
        { x: 174, y: 114 },
      ],
    ],
  },
] as const;

/**
 * Data-driven object anchor registry covering the complete already-furnished
 * Maple Row dining room (3 staggered dining table groups + 6 independent chairs
 * + rugs + plants + chalkboard + 3 ceiling pendants + 3 linked window bays +
 * 6 parented tabletop slots + wall sconces + wall art + bench + seasonal garlands).
 *
 * Depth layering convention in RestaurantBackdrop:
 *   1     Exterior Maple Row scenery
 *   2     Window glass sheen overlay
 *   3     Interior shell master
 *   4     Masked wall finish overlay
 *   5     Masked floor finish overlay
 *   6     Floor rugs & flat floor textiles
 *   7     Window treatments (mounted per windowMountStyle inside bay frames)
 *   8     Wall decor & wall sconces
 *   9.5+  Y-sorted dining room furniture, benches, chairs, tables, tabletops, plants
 *         (computed smoothly from baseline Y so front tables occlude back tables cleanly)
 *   14    Ceiling pendant lights + subtle warm light pools
 *   14.6  Seasonal beam garlands
 *   16    Dusk ambient tint
 *   20    CustomerSprite (hidden during decoration mode)
 *   29.5  Illustrated watercolor counter cabinet front face
 *   30    Full-width foreground oak counter slab + masked finish composite
 *   31-32 Grounded foreground counter props (POS register, tip jar, spice caddy)
 */
export const RESTAURANT_ANCHORS: readonly AnchorDef[] = [
  // ---- WINDOW BAYS (3 storefront bays controlled as Linked All-3 Group or per-bay) ----
  {
    id: 'window_bay_left',
    label: 'Left Window Bay',
    shortLabel: 'Left Bay',
    category: 'windows',
    allowedCategories: ['windows'],
    groupId: 'window_bays',
    x: 473,
    y: 243,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 194,
    fitHeight: 256,
    hitWidth: 186,
    hitHeight: 250,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 7,
    clearanceZone: 'Left bay window glass opening',
    defaultItemId: null,
  },
  {
    id: 'window_bay_center',
    label: 'Center Window Bay',
    shortLabel: 'Center Bay',
    category: 'windows',
    allowedCategories: ['windows'],
    groupId: 'window_bays',
    x: 723,
    y: 243,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 204,
    fitHeight: 256,
    hitWidth: 196,
    hitHeight: 250,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 7,
    clearanceZone: 'Center bay window glass opening',
    defaultItemId: null,
  },
  {
    id: 'window_bay_right',
    label: 'Right Window Bay',
    shortLabel: 'Right Bay',
    category: 'windows',
    allowedCategories: ['windows'],
    groupId: 'window_bays',
    x: 976,
    y: 243,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 192,
    fitHeight: 256,
    hitWidth: 184,
    hitHeight: 250,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 7,
    clearanceZone: 'Right bay window glass opening',
    defaultItemId: null,
  },

  // ---- SEASONAL GARLANDS (3 upper window lintel mounts) ----
  {
    id: 'seasonal_bay_left',
    label: 'Left Window Beam',
    shortLabel: 'Left Beam',
    category: 'seasonal',
    allowedCategories: ['seasonal'],
    x: 473,
    y: 68,
    originX: 0.5,
    originY: 0.2,
    fitWidth: 196,
    fitHeight: 74,
    hitWidth: 168,
    hitHeight: 48,
    hitOffsetY: 16,
    rotationDeg: 0,
    depth: 13.2,
    clearanceZone: 'Upper lintel above left window bay',
    defaultItemId: null,
  },
  {
    id: 'seasonal_bay_center',
    label: 'Center Window Beam',
    shortLabel: 'Center Beam',
    category: 'seasonal',
    allowedCategories: ['seasonal'],
    x: 723,
    y: 68,
    originX: 0.5,
    originY: 0.2,
    fitWidth: 206,
    fitHeight: 74,
    hitWidth: 178,
    hitHeight: 48,
    hitOffsetY: 16,
    rotationDeg: 0,
    depth: 13.2,
    clearanceZone: 'Upper lintel above center window bay',
    defaultItemId: null,
  },
  {
    id: 'seasonal_bay_right',
    label: 'Right Window Beam',
    shortLabel: 'Right Beam',
    category: 'seasonal',
    allowedCategories: ['seasonal'],
    x: 976,
    y: 68,
    originX: 0.5,
    originY: 0.2,
    fitWidth: 196,
    fitHeight: 74,
    hitWidth: 168,
    hitHeight: 48,
    hitOffsetY: 16,
    rotationDeg: 0,
    depth: 13.2,
    clearanceZone: 'Upper lintel above right window bay',
    defaultItemId: null,
  },

  // ---- CEILING PENDANT LIGHTS (3 timber-beam mounts) ----
  {
    id: 'ceiling_light_left',
    label: 'Left Ceiling Pendant',
    shortLabel: 'Left Lamp',
    category: 'ceiling_lights',
    allowedCategories: ['ceiling_lights'],
    x: 473,
    y: 36,
    originX: 0.5,
    originY: 0.08,
    fitWidth: 108,
    fitHeight: 126,
    hitWidth: 86,
    hitHeight: 104,
    hitOffsetY: 48,
    rotationDeg: 0,
    depth: 14,
    clearanceZone: 'Timber ceiling beam above left bay',
    defaultItemId: 'pendant_lamps_terracotta_default',
  },
  {
    id: 'ceiling_light_center',
    label: 'Center Ceiling Pendant',
    shortLabel: 'Center Lamp',
    category: 'ceiling_lights',
    allowedCategories: ['ceiling_lights'],
    x: 723,
    y: 28,
    originX: 0.5,
    originY: 0.08,
    fitWidth: 118,
    fitHeight: 138,
    hitWidth: 94,
    hitHeight: 112,
    hitOffsetY: 52,
    rotationDeg: 0,
    depth: 14,
    clearanceZone: 'Central timber beam',
    defaultItemId: 'pendant_lamps_terracotta_default',
  },
  {
    id: 'ceiling_light_right',
    label: 'Right Ceiling Pendant',
    shortLabel: 'Right Lamp',
    category: 'ceiling_lights',
    allowedCategories: ['ceiling_lights'],
    x: 976,
    y: 36,
    originX: 0.5,
    originY: 0.08,
    fitWidth: 108,
    fitHeight: 126,
    hitWidth: 86,
    hitHeight: 104,
    hitOffsetY: 48,
    rotationDeg: 0,
    depth: 14,
    clearanceZone: 'Timber ceiling beam above right bay',
    defaultItemId: 'pendant_lamps_terracotta_default',
  },

  // ---- WALL SCONCES (2 side plaster mounts) ----
  {
    id: 'wall_sconce_left',
    label: 'Left Wall Sconce',
    shortLabel: 'Left Sconce',
    category: 'wall_lights',
    allowedCategories: ['wall_lights'],
    x: 112,
    y: 220,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 70,
    fitHeight: 84,
    hitWidth: 68,
    hitHeight: 80,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8.5,
    clearanceZone: 'Left side plaster panel',
    defaultItemId: null,
  },
  {
    id: 'wall_sconce_right',
    label: 'Right Wall Sconce',
    shortLabel: 'Right Sconce',
    category: 'wall_lights',
    allowedCategories: ['wall_lights'],
    x: 1142,
    y: 220,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 70,
    fitHeight: 84,
    hitWidth: 68,
    hitHeight: 80,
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
    shortLabel: 'Right Wall',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 1216,
    y: 266,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 112,
    fitHeight: 132,
    hitWidth: 104,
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
    shortLabel: 'Left Wall',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 52,
    y: 242,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 84,
    fitHeight: 104,
    hitWidth: 78,
    hitHeight: 100,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8,
    clearanceZone: 'Left upper plaster wall panel',
    defaultItemId: null,
  },
  {
    id: 'wall_art_center_spandrel',
    label: 'Center-Left Pillar Mount',
    shortLabel: 'Left Pillar',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 590,
    y: 222,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 64,
    fitHeight: 82,
    hitWidth: 58,
    hitHeight: 78,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8,
    clearanceZone: 'Center-left architectural timber pillar mount',
    defaultItemId: null,
  },
  {
    id: 'wall_art_right_pillar',
    label: 'Center-Right Pillar Mount',
    shortLabel: 'Right Pillar',
    category: 'wall_decor',
    allowedCategories: ['wall_decor'],
    x: 860,
    y: 222,
    originX: 0.5,
    originY: 0.5,
    fitWidth: 64,
    fitHeight: 82,
    hitWidth: 58,
    hitHeight: 78,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 8,
    clearanceZone: 'Center-right architectural timber pillar mount',
    defaultItemId: null,
  },

  // ---- FLOOR DECOR / RUGS (2 clear dining floor anchors beneath seating groups) ----
  {
    id: 'rug_dining_center',
    label: 'Center Dining Rug',
    shortLabel: 'Center Rug',
    category: 'floor_decor',
    allowedCategories: ['floor_decor'],
    x: 734,
    y: 544,
    originX: 0.5,
    originY: 0.55,
    fitWidth: 278,
    fitHeight: 104,
    hitWidth: 214,
    hitHeight: 62,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 6,
    clearanceZone: 'Center floor beneath Center-Front dining group (clear of doorway)',
    defaultItemId: 'rug_jute_default',
  },
  {
    id: 'rug_dining_right',
    label: 'Right Floor Accent',
    shortLabel: 'Right Rug',
    category: 'floor_decor',
    allowedCategories: ['floor_decor'],
    x: 978,
    y: 510,
    originX: 0.5,
    originY: 0.55,
    fitWidth: 192,
    fitHeight: 84,
    hitWidth: 152,
    hitHeight: 58,
    hitOffsetY: 0,
    rotationDeg: 0,
    depth: 6,
    clearanceZone: 'Right bay dining floor zone',
    defaultItemId: null,
  },

  // ---- WINDOW BENCH / CONSOLE SEATING (flush against center bay wainscoting) ----
  {
    id: 'window_bench_center',
    label: 'Center Window Seating',
    shortLabel: 'Center Bench',
    category: 'benches',
    allowedCategories: ['benches'],
    x: 724,
    y: 468,
    originX: 0.5,
    originY: 0.92,
    fitWidth: 192,
    fitHeight: 118,
    hitWidth: 168,
    hitHeight: 84,
    hitOffsetY: -42,
    rotationDeg: 0,
    depth: 9.2,
    clearanceZone: 'Flush against center window bay wainscoting',
    defaultItemId: null,
  },

  // =========================================================================
  // DINING GROUP 1 — LEFT BAY TABLE & CHAIRS (depth-staggered mid-ground)
  // Positioned cleanly east of customer route (x = 420..564, clear of x = 156..366)
  // =========================================================================
  {
    id: 'chair_left_bay_l',
    label: 'Left Table — Left Chair',
    shortLabel: 'Left Grp L',
    category: 'chairs',
    allowedCategories: ['chairs'],
    groupId: 'dining_group_left',
    x: 424,
    y: 522,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 78,
    fitHeight: 108,
    hitWidth: 64,
    hitHeight: 92,
    hitOffsetY: -46,
    rotationDeg: 0,
    depth: 10.6,
    parentAnchorId: 'table_left_bay',
    parentOffsetX: -68,
    parentOffsetY: -2,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Left bay table west chair (east of customer walk-in corridor)',
    defaultItemId: 'furniture_bistro_chair_default',
  },
  {
    id: 'chair_left_bay_r',
    label: 'Left Table — Right Chair',
    shortLabel: 'Left Grp R',
    category: 'chairs',
    allowedCategories: ['chairs'],
    groupId: 'dining_group_left',
    x: 560,
    y: 522,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 78,
    fitHeight: 108,
    hitWidth: 64,
    hitHeight: 92,
    hitOffsetY: -46,
    rotationDeg: 0,
    depth: 10.6,
    flipX: true,
    parentAnchorId: 'table_left_bay',
    parentOffsetX: 68,
    parentOffsetY: -2,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Left bay table east chair',
    defaultItemId: 'furniture_bistro_chair_default',
  },
  {
    id: 'table_left_bay',
    label: 'Left Bay Table',
    shortLabel: 'Left Table',
    category: 'tables',
    allowedCategories: ['tables'],
    groupId: 'dining_group_left',
    x: 492,
    y: 524,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 118,
    fitHeight: 124,
    hitWidth: 104,
    hitHeight: 96,
    hitOffsetY: -50,
    rotationDeg: 0,
    depth: 10.7,
    clearanceZone: 'Left bay dining zone east of doorway route',
    defaultItemId: 'furniture_bistro_default',
  },

  // =========================================================================
  // DINING GROUP 2 — CENTER-FRONT TABLE & CHAIRS (prominent foreground-dining)
  // Grounded over the Braided Jute Rug with larger perspective scale
  // =========================================================================
  {
    id: 'chair_center_front_l',
    label: 'Center Table — Left Chair',
    shortLabel: 'Center L',
    category: 'chairs',
    allowedCategories: ['chairs'],
    groupId: 'dining_group_center',
    x: 656,
    y: 552,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 88,
    fitHeight: 122,
    hitWidth: 72,
    hitHeight: 102,
    hitOffsetY: -50,
    rotationDeg: 0,
    depth: 11.4,
    parentAnchorId: 'table_center_front',
    parentOffsetX: -78,
    parentOffsetY: -2,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Center-front table west chair over braided rug',
    defaultItemId: 'furniture_bistro_chair_default',
  },
  {
    id: 'chair_center_front_r',
    label: 'Center Table — Right Chair',
    shortLabel: 'Center R',
    category: 'chairs',
    allowedCategories: ['chairs'],
    groupId: 'dining_group_center',
    x: 812,
    y: 552,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 88,
    fitHeight: 122,
    hitWidth: 72,
    hitHeight: 102,
    hitOffsetY: -50,
    rotationDeg: 0,
    depth: 11.4,
    flipX: true,
    parentAnchorId: 'table_center_front',
    parentOffsetX: 78,
    parentOffsetY: -2,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Center-front table east chair over braided rug',
    defaultItemId: 'furniture_bistro_chair_default',
  },
  {
    id: 'table_center_front',
    label: 'Center Dining Table',
    shortLabel: 'Center Table',
    category: 'tables',
    allowedCategories: ['tables'],
    groupId: 'dining_group_center',
    x: 734,
    y: 554,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 134,
    fitHeight: 140,
    hitWidth: 118,
    hitHeight: 106,
    hitOffsetY: -56,
    rotationDeg: 0,
    depth: 11.5,
    clearanceZone: 'Primary center dining floor clear of doorway & behind counter lip',
    defaultItemId: 'furniture_bistro_default',
  },

  // =========================================================================
  // DINING GROUP 3 — RIGHT BAY TABLE & CHAIRS (depth-staggered back-right)
  // =========================================================================
  {
    id: 'chair_right_bay_l',
    label: 'Right Table — Left Chair',
    shortLabel: 'Right Grp L',
    category: 'chairs',
    allowedCategories: ['chairs'],
    groupId: 'dining_group_right',
    x: 912,
    y: 512,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 74,
    fitHeight: 104,
    hitWidth: 62,
    hitHeight: 88,
    hitOffsetY: -44,
    rotationDeg: 0,
    depth: 10.3,
    parentAnchorId: 'table_right_bay',
    parentOffsetX: -66,
    parentOffsetY: -2,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Right bay table west chair',
    defaultItemId: 'furniture_bistro_chair_default',
  },
  {
    id: 'chair_right_bay_r',
    label: 'Right Table — Right Chair',
    shortLabel: 'Right Grp R',
    category: 'chairs',
    allowedCategories: ['chairs'],
    groupId: 'dining_group_right',
    x: 1044,
    y: 512,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 74,
    fitHeight: 104,
    hitWidth: 62,
    hitHeight: 88,
    hitOffsetY: -44,
    rotationDeg: 0,
    depth: 10.3,
    flipX: true,
    parentAnchorId: 'table_right_bay',
    parentOffsetX: 66,
    parentOffsetY: -2,
    hiddenByParentCompoundSet: true,
    clearanceZone: 'Right bay table east chair (clear of right corner plant)',
    defaultItemId: 'furniture_bistro_chair_default',
  },
  {
    id: 'table_right_bay',
    label: 'Right Bay Table',
    shortLabel: 'Right Table',
    category: 'tables',
    allowedCategories: ['tables'],
    groupId: 'dining_group_right',
    x: 978,
    y: 514,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 114,
    fitHeight: 118,
    hitWidth: 100,
    hitHeight: 92,
    hitOffsetY: -48,
    rotationDeg: 0,
    depth: 10.4,
    clearanceZone: 'Right bay dining floor clear of right corner plant',
    defaultItemId: 'furniture_bistro_default',
  },

  // ---- TABLETOP DECORATIONS (6 anchors parented to all 3 tables, 2 per table) ----
  {
    id: 'tabletop_left_l',
    label: 'Left Table Accent (L)',
    shortLabel: 'Left Tbl L',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    groupId: 'dining_group_left',
    x: 474,
    y: 440,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 42,
    fitHeight: 42,
    hitWidth: 40,
    hitHeight: 40,
    hitOffsetY: -16,
    rotationDeg: 0,
    depth: 10.95,
    parentAnchorId: 'table_left_bay',
    parentOffsetX: -18,
    parentOffsetY: -86,
    clearanceZone: 'Parented to Left Bay Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_left_r',
    label: 'Left Table Accent (R)',
    shortLabel: 'Left Tbl R',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    groupId: 'dining_group_left',
    x: 512,
    y: 440,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 42,
    fitHeight: 42,
    hitWidth: 40,
    hitHeight: 40,
    hitOffsetY: -16,
    rotationDeg: 0,
    depth: 10.95,
    parentAnchorId: 'table_left_bay',
    parentOffsetX: 20,
    parentOffsetY: -86,
    clearanceZone: 'Parented to Left Bay Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_center_l',
    label: 'Center Table Accent (L)',
    shortLabel: 'Center Tbl L',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    groupId: 'dining_group_center',
    x: 712,
    y: 460,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 48,
    fitHeight: 48,
    hitWidth: 44,
    hitHeight: 44,
    hitOffsetY: -18,
    rotationDeg: 0,
    depth: 11.75,
    parentAnchorId: 'table_center_front',
    parentOffsetX: -22,
    parentOffsetY: -96,
    clearanceZone: 'Parented to Center Dining Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_center_r',
    label: 'Center Table Accent (R)',
    shortLabel: 'Center Tbl R',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    groupId: 'dining_group_center',
    x: 756,
    y: 460,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 48,
    fitHeight: 48,
    hitWidth: 44,
    hitHeight: 44,
    hitOffsetY: -18,
    rotationDeg: 0,
    depth: 11.75,
    parentAnchorId: 'table_center_front',
    parentOffsetX: 22,
    parentOffsetY: -96,
    clearanceZone: 'Parented to Center Dining Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_right_l',
    label: 'Right Table Accent (L)',
    shortLabel: 'Right Tbl L',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    groupId: 'dining_group_right',
    x: 960,
    y: 432,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 40,
    fitHeight: 40,
    hitWidth: 38,
    hitHeight: 38,
    hitOffsetY: -16,
    rotationDeg: 0,
    depth: 10.65,
    parentAnchorId: 'table_right_bay',
    parentOffsetX: -18,
    parentOffsetY: -82,
    clearanceZone: 'Parented to Right Bay Table surface',
    defaultItemId: null,
  },
  {
    id: 'tabletop_right_r',
    label: 'Right Table Accent (R)',
    shortLabel: 'Right Tbl R',
    category: 'tabletop_decor',
    allowedCategories: ['tabletop_decor'],
    groupId: 'dining_group_right',
    x: 996,
    y: 432,
    originX: 0.5,
    originY: 0.88,
    fitWidth: 40,
    fitHeight: 40,
    hitWidth: 38,
    hitHeight: 38,
    hitOffsetY: -16,
    rotationDeg: 0,
    depth: 10.65,
    parentAnchorId: 'table_right_bay',
    parentOffsetX: 18,
    parentOffsetY: -82,
    clearanceZone: 'Parented to Right Bay Table surface',
    defaultItemId: null,
  },

  // ---- FLOOR PLANTS (3 clear corner / pillar floor anchors) ----
  {
    id: 'plant_right_corner',
    label: 'Right Corner Planter',
    shortLabel: 'Right Corner',
    category: 'plants',
    allowedCategories: ['plants'],
    x: 1172,
    y: 538,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 152,
    fitHeight: 182,
    hitWidth: 112,
    hitHeight: 150,
    hitOffsetY: -72,
    rotationDeg: 0,
    depth: 11.2,
    clearanceZone: 'Far-right corner clear of window, right table, & chalkboard',
    defaultItemId: 'plant_monstera_default',
  },
  {
    id: 'plant_left_corner',
    label: 'Left Corner Planter',
    shortLabel: 'Left Corner',
    category: 'plants',
    allowedCategories: ['plants'],
    x: 84,
    y: 534,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 142,
    fitHeight: 172,
    hitWidth: 106,
    hitHeight: 144,
    hitOffsetY: -68,
    rotationDeg: 0,
    depth: 11.1,
    clearanceZone: 'Far-left wall corner west of doorway aisle',
    defaultItemId: null,
  },
  {
    id: 'plant_window_pillar',
    label: 'Window Pillar Planter',
    shortLabel: 'Pillar Plant',
    category: 'plants',
    allowedCategories: ['plants'],
    x: 590,
    y: 470,
    originX: 0.5,
    originY: 0.94,
    fitWidth: 106,
    fitHeight: 132,
    hitWidth: 82,
    hitHeight: 110,
    hitOffsetY: -54,
    rotationDeg: 0,
    depth: 9.4,
    clearanceZone: 'Tucked beside center-left timber column between left & center bays',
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

/** Legacy v1 anchor ID -> v2 multi-table anchor ID mapping for seamless save migration. */
export const LEGACY_V1_ANCHOR_ID_MAP: Readonly<Record<string, string>> = {
  dining_center_set: 'table_center_front',
  chair_center_left: 'chair_center_front_l',
  chair_center_right: 'chair_center_front_r',
  dining_right_table: 'table_right_bay',
  chair_right_left: 'chair_right_bay_l',
  chair_right_right: 'chair_right_bay_r',
  tabletop_center_left: 'tabletop_center_l',
  tabletop_center_right: 'tabletop_center_r',
  tabletop_right_left: 'tabletop_right_l',
  tabletop_right_right: 'tabletop_right_r',
};

export function getAnchorById(anchorId: string): AnchorDef | null {
  return RESTAURANT_ANCHORS_BY_ID[anchorId] ?? null;
}

export function getAnchorsForCategory(
  category: AnchorCategoryId,
): readonly AnchorDef[] {
  return RESTAURANT_ANCHORS.filter((a) => a.allowedCategories.includes(category));
}

export function isWindowBayAnchorId(anchorId: string): anchorId is WindowBayAnchorId {
  return (WINDOW_BAY_ANCHOR_IDS as readonly string[]).includes(anchorId);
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

/**
 * Computes consistent Y-sorted Phaser depth for dining room floor items so
 * front-row tables & chairs cleanly occlude rear-row furniture while remaining
 * behind the depth-30 foreground service counter.
 */
export function computeAnchorRenderDepth(anchor: AnchorDef): number {
  const pos = resolveAnchorWorldPosition(anchor);
  const base = RENDER_BANDS.FLOOR_FURNITURE_BASE;
  if (anchor.category === 'tables') {
    return base + (pos.y - 450) * 0.015;
  }
  if (anchor.category === 'chairs') {
    return base + (pos.y - 450) * 0.015 + RENDER_BANDS.FLOOR_CHAIR_DEPTH_OFFSET;
  }
  if (anchor.category === 'tabletop_decor') {
    const parent = anchor.parentAnchorId
      ? RESTAURANT_ANCHORS_BY_ID[anchor.parentAnchorId]
      : null;
    const parentY = parent ? resolveAnchorWorldPosition(parent).y : pos.y;
    return base + (parentY - 450) * 0.015 + RENDER_BANDS.FLOOR_TABLETOP_DEPTH_OFFSET;
  }
  if (anchor.category === 'plants') {
    return base + (pos.y - 450) * 0.015 + RENDER_BANDS.FLOOR_PLANT_DEPTH_OFFSET;
  }
  if (anchor.category === 'benches') {
    return base + (pos.y - 450) * 0.015 + RENDER_BANDS.FLOOR_BENCH_DEPTH_OFFSET;
  }
  if (anchor.category === 'windows') return RENDER_BANDS.WINDOW_TREATMENTS;
  if (anchor.category === 'floor_decor') return RENDER_BANDS.FLOOR_RUGS;
  if (anchor.category === 'seasonal') return RENDER_BANDS.SEASONAL_GARLANDS;
  if (anchor.category === 'ceiling_lights') return RENDER_BANDS.CEILING_LIGHTS;
  return anchor.depth;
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

  if (target.kind === 'window_group') {
    return item.compatibleCategories.includes('windows');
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
  if (target.kind === 'window_group') {
    return 'windows';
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
  if (category === 'windows') {
    if (layout.windowGroup.mode === 'linked_all') {
      return { kind: 'window_group' };
    }
    return { kind: 'anchor', anchorId: 'window_bay_center' };
  }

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
 * Checks foreground counter first (so clicks on the full-width counter never accidentally
 * hit dining tables behind it), then active anchors front-to-back, then remaining surfaces.
 * When a window bay is tapped while windowGroup.mode === 'linked_all', returns `{ kind: 'window_group' }`
 * unless `preferIndividualWindowBay` is requested.
 */
export function findCustomizationTargetAtPoint(
  x: number,
  y: number,
  layout: RestaurantLayoutData,
  options?: {
    readonly includeEmptyAnchors?: boolean;
    readonly preferIndividualWindowBay?: boolean;
  },
): CustomizationTarget | null {
  const includeEmpty = options?.includeEmptyAnchors ?? true;

  // 1. Foreground counter always occludes dining floor objects behind it
  if (y >= COUNTER_SLAB_TOP_Y && y <= 720 && x >= 0 && x <= 1280) {
    return { kind: 'surface', surface: 'counter' };
  }

  // 2. Check active object anchors front-to-back by rendered depth
  const sortedAnchors = [...RESTAURANT_ANCHORS].sort((a, b) => {
    const depthDiff = computeAnchorRenderDepth(b) - computeAnchorRenderDepth(a);
    if (Math.abs(depthDiff) > 0.001) return depthDiff;
    const aOcc = layout.anchors[a.id] ? 1 : 0;
    const bOcc = layout.anchors[b.id] ? 1 : 0;
    return bOcc - aOcc;
  });

  for (const anchor of sortedAnchors) {
    if (!isAnchorActiveInLayout(anchor.id, layout)) continue;
    const isOccupied = Boolean(layout.anchors[anchor.id]);
    if (!includeEmpty && !isOccupied) continue;

    const pos = resolveAnchorWorldPosition(anchor);
    const hitCenterY = pos.y + anchor.hitOffsetY;
    const halfW =
      (isOccupied || anchor.category === 'windows'
        ? anchor.hitWidth
        : Math.min(anchor.hitWidth, 58)) / 2;
    const halfH =
      (isOccupied || anchor.category === 'windows'
        ? anchor.hitHeight
        : Math.min(anchor.hitHeight, 58)) / 2;

    if (
      x >= pos.x - halfW &&
      x <= pos.x + halfW &&
      y >= hitCenterY - halfH &&
      y <= hitCenterY + halfH
    ) {
      if (
        anchor.category === 'windows' &&
        !options?.preferIndividualWindowBay &&
        layout.windowGroup.mode === 'linked_all'
      ) {
        return { kind: 'window_group' };
      }
      return { kind: 'anchor', anchorId: anchor.id };
    }
  }

  // 3. Remaining global surface regions (floor -> walls)
  for (const region of SURFACE_REGIONS) {
    for (const poly of region.polygons) {
      if (isPointInPolygon(x, y, poly)) {
        return { kind: 'surface', surface: region.surface };
      }
    }
  }

  return null;
}
