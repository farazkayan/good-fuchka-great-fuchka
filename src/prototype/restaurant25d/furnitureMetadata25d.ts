/**
 * Pixel-measured 2.5D furniture grounding & foot-contact metadata (Task 017.8.1).
 *
 * Every origin and foot-contact point below was measured directly from the alpha
 * masks of the approved hand-painted PNG assets (`public/assets/restaurant/`)
 * after `RestaurantAssetLoader`'s runtime connected-component / auto-trim pass
 * (`maxDim = 512`, `pad = 4`).
 *
 * Zero Phaser or Three.js dependencies so this module can be thoroughly verified
 * in fast pure Node unit tests.
 */

export type GroundingProfileId =
  | 'bistro_table'
  | 'bistro_chair_left'
  | 'bistro_chair_right'
  | 'window_bench'
  | 'plant_rubber'
  | 'plant_monstera'
  | 'tabletop_condiments'
  | 'tabletop_chai';

/**
 * Single physical floor-contact point (leg tip, trestle foot, or pot base point)
 * expressed in normalized `[0..1]` sprite texture coordinates.
 */
export interface FootContactPoint {
  readonly id: string;
  /** Normalized X coordinate in trimmed texture space `[0..1]`. */
  readonly nx: number;
  /** Normalized Y coordinate in trimmed texture space `[0..1]`. */
  readonly ny: number;
  /** Horizontal radius of the tight contact occlusion dot, relative to displayWidth. */
  readonly radiusXRatio: number;
  /** Vertical radius of the tight contact occlusion dot, relative to displayWidth. */
  readonly radiusYRatio: number;
  /** Darkness/weight of the contact crevice (`0..1`). Front/load-bearing feet are strongest. */
  readonly contactStrength: number;
  /** Directional cast streak weight from this leg along Maple Row's sunlight vector (`0..1`). */
  readonly castWeight: number;
}

export interface UnderBodyOcclusionSpec {
  readonly nx: number;
  readonly ny: number;
  readonly rxRatio: number;
  readonly ryRatio: number;
  readonly alpha: number;
}

export interface CanopyCastSpec {
  readonly nx: number;
  readonly ny: number;
  readonly rxRatio: number;
  readonly ryRatio: number;
  readonly alpha: number;
  /** Cast reach relative to displayWidth along Maple Row's sunlight direction. */
  readonly lengthRatio: number;
}

export interface FurnitureAssetGroundingProfile {
  readonly id: GroundingProfileId;
  /** Calibrated bounding box at `CANONICAL_REF_FLOOR_Y` (scale = 1.0). */
  readonly canonicalFitWidth: number;
  readonly canonicalFitHeight: number;
  /**
   * True measured floor-plane contact centroid `(originX, originY)` derived from
   * the asset's actual leg tips or planter saucer contact rim.
   */
  readonly contactOriginX: number;
  readonly contactOriginY: number;
  /** Normalized Y of the rear-most foot touching the floor (for baseboard clearance). */
  readonly highestFootNy: number;
  /** Normalized Y of the front-most foot touching the floor (for counter-lip clearance). */
  readonly lowestFootNy: number;
  /** Half-width of the physical floor footprint relative to displayWidth (for wall clamping & selection halo). */
  readonly halfFootprintRatioX: number;
  /** Physical footprint depth (front-to-back) in stage px relative to displayHeight. */
  readonly footprintDepthRatioY: number;
  /** Individual measured floor-contact points (legs or curved saucer rim). */
  readonly footContacts: readonly FootContactPoint[];
  /** Soft under-seat / under-tabletop / under-pot ambient occlusion pool. */
  readonly underBodyOcclusion: UnderBodyOcclusionSpec;
  /** Directional cast shadow from upper body/seat/tabletop/foliage. */
  readonly canopyCast: CanopyCastSpec;
  /** Whether the contact silhouette is a continuous circular pot saucer rather than discrete legs. */
  readonly isCircularBase?: boolean;
}

/**
 * Single canonical floor Y coordinate at which all furniture pieces in the dining
 * room share a unified real-world scale (`perspectiveScale = 1.0`).
 *
 * Eliminates the Task 017.8 bug where each table had its own `refFloorY === initialY`
 * and chairs were shrunk 24% relative to their paired bistro tables.
 */
export const CANONICAL_REF_FLOOR_Y = 520;

/**
 * Measured asset profiles grounded directly to the pixel bounds of:
 * - `furniture_bistro_default.png` (3 components: left chair 321x531, table 370x469, right chair 322x530)
 * - `furniture_upholstered_window_bench.png` (trimmed 879x742)
 * - `plant_rubber_plant.png` (trimmed 622x921, saucer width ratio 0.40)
 * - `plant_monstera_default.png` (trimmed 679x906, saucer width ratio 0.40)
 * - Tabletop props (`atlas_wooden_condiment_caddy`, `atlas_chai_cup_and_saucer`)
 */
export const FURNITURE_GROUNDING_PROFILES: Readonly<
  Record<GroundingProfileId, FurnitureAssetGroundingProfile>
> = {
  bistro_table: {
    id: 'bistro_table',
    // Original aspect 370x469 (0.789). At scale 0.264 -> ~98x124 px at y=520.
    canonicalFitWidth: 100,
    canonicalFitHeight: 124,
    // Centroid of the 4 splayed bistro legs: (0.184,0.818), (0.372,0.981), (0.606,0.752), (0.831,0.897)
    contactOriginX: 0.498,
    contactOriginY: 0.862,
    highestFootNy: 0.752,
    lowestFootNy: 0.981,
    halfFootprintRatioX: 0.36,
    footprintDepthRatioY: 0.23,
    footContacts: [
      {
        id: 'front_left',
        nx: 0.184,
        ny: 0.818,
        radiusXRatio: 0.088,
        radiusYRatio: 0.042,
        contactStrength: 0.88,
        castWeight: 0.85,
      },
      {
        id: 'front_center',
        nx: 0.372,
        ny: 0.981,
        radiusXRatio: 0.095,
        radiusYRatio: 0.046,
        contactStrength: 1.0,
        castWeight: 1.0,
      },
      {
        id: 'rear_right',
        nx: 0.606,
        ny: 0.752,
        radiusXRatio: 0.08,
        radiusYRatio: 0.038,
        contactStrength: 0.74,
        castWeight: 0.65,
      },
      {
        id: 'front_right',
        nx: 0.831,
        ny: 0.897,
        radiusXRatio: 0.092,
        radiusYRatio: 0.044,
        contactStrength: 0.94,
        castWeight: 0.92,
      },
    ],
    underBodyOcclusion: {
      nx: 0.5,
      ny: 0.862,
      rxRatio: 0.44,
      ryRatio: 0.145,
      alpha: 0.15,
    },
    canopyCast: {
      nx: 0.52,
      ny: 0.87,
      rxRatio: 0.5,
      ryRatio: 0.16,
      alpha: 0.135,
      lengthRatio: 0.24,
    },
  },

  bistro_chair_left: {
    id: 'bistro_chair_left',
    // Original aspect 321x531 (0.605). Matches table's 1:1 painted scale (~83x137 px at y=520)
    // so chair seat height & backrest align authentically with the bistro table!
    canonicalFitWidth: 84,
    canonicalFitHeight: 137,
    // Centroid of 4 chair legs: (0.114,0.848), (0.494,0.983), (0.566,0.774), (0.946,0.873)
    contactOriginX: 0.53,
    contactOriginY: 0.87,
    highestFootNy: 0.774,
    lowestFootNy: 0.983,
    halfFootprintRatioX: 0.43,
    footprintDepthRatioY: 0.21,
    footContacts: [
      {
        id: 'rear_left',
        nx: 0.114,
        ny: 0.848,
        radiusXRatio: 0.092,
        radiusYRatio: 0.044,
        contactStrength: 0.86,
        castWeight: 0.82,
      },
      {
        id: 'front_left',
        nx: 0.494,
        ny: 0.983,
        radiusXRatio: 0.1,
        radiusYRatio: 0.048,
        contactStrength: 1.0,
        castWeight: 1.0,
      },
      {
        id: 'rear_right',
        nx: 0.566,
        ny: 0.774,
        radiusXRatio: 0.084,
        radiusYRatio: 0.039,
        contactStrength: 0.74,
        castWeight: 0.65,
      },
      {
        id: 'front_right',
        nx: 0.946,
        ny: 0.873,
        radiusXRatio: 0.094,
        radiusYRatio: 0.045,
        contactStrength: 0.92,
        castWeight: 0.9,
      },
    ],
    underBodyOcclusion: {
      nx: 0.52,
      ny: 0.872,
      rxRatio: 0.45,
      ryRatio: 0.145,
      alpha: 0.135,
    },
    canopyCast: {
      nx: 0.54,
      ny: 0.88,
      rxRatio: 0.46,
      ryRatio: 0.15,
      alpha: 0.125,
      lengthRatio: 0.23,
    },
  },

  bistro_chair_right: {
    id: 'bistro_chair_right',
    // Artist's native hand-painted right-hand chair (`topThree[2]` of furniture_bistro_default.png),
    // preserving consistent upper-left Maple Row sunlight highlights (zero flipX distortion!).
    canonicalFitWidth: 84,
    canonicalFitHeight: 137,
    // Centroid of 4 legs: (0.046,0.874), (0.436,0.774), (0.500,0.983), (0.876,0.848)
    contactOriginX: 0.464,
    contactOriginY: 0.87,
    highestFootNy: 0.774,
    lowestFootNy: 0.983,
    halfFootprintRatioX: 0.43,
    footprintDepthRatioY: 0.21,
    footContacts: [
      {
        id: 'front_left',
        nx: 0.046,
        ny: 0.874,
        radiusXRatio: 0.094,
        radiusYRatio: 0.045,
        contactStrength: 0.92,
        castWeight: 0.9,
      },
      {
        id: 'rear_left',
        nx: 0.436,
        ny: 0.774,
        radiusXRatio: 0.084,
        radiusYRatio: 0.039,
        contactStrength: 0.74,
        castWeight: 0.65,
      },
      {
        id: 'front_right',
        nx: 0.5,
        ny: 0.983,
        radiusXRatio: 0.1,
        radiusYRatio: 0.048,
        contactStrength: 1.0,
        castWeight: 1.0,
      },
      {
        id: 'rear_right',
        nx: 0.876,
        ny: 0.848,
        radiusXRatio: 0.092,
        radiusYRatio: 0.044,
        contactStrength: 0.86,
        castWeight: 0.82,
      },
    ],
    underBodyOcclusion: {
      nx: 0.47,
      ny: 0.872,
      rxRatio: 0.45,
      ryRatio: 0.145,
      alpha: 0.135,
    },
    canopyCast: {
      nx: 0.49,
      ny: 0.88,
      rxRatio: 0.46,
      ryRatio: 0.15,
      alpha: 0.125,
      lengthRatio: 0.23,
    },
  },

  window_bench: {
    id: 'window_bench',
    // Original aspect 879x742 (1.185). At y=474 (scale ~0.87) renders ~141x120 px
    // with balanced proportions beneath the center window sill & behind center seating.
    canonicalFitWidth: 162,
    canonicalFitHeight: 138,
    // Centroid of 4 bench legs: (0.050,0.839), (0.234,0.988), (0.749,0.691), (0.956,0.792)
    contactOriginX: 0.497,
    contactOriginY: 0.828,
    highestFootNy: 0.691,
    lowestFootNy: 0.988,
    halfFootprintRatioX: 0.46,
    footprintDepthRatioY: 0.29,
    footContacts: [
      {
        id: 'rear_left',
        nx: 0.05,
        ny: 0.839,
        radiusXRatio: 0.06,
        radiusYRatio: 0.028,
        contactStrength: 0.85,
        castWeight: 0.78,
      },
      {
        id: 'front_left',
        nx: 0.234,
        ny: 0.988,
        radiusXRatio: 0.066,
        radiusYRatio: 0.032,
        contactStrength: 1.0,
        castWeight: 0.95,
      },
      {
        id: 'rear_right',
        nx: 0.749,
        ny: 0.691,
        radiusXRatio: 0.056,
        radiusYRatio: 0.025,
        contactStrength: 0.72,
        castWeight: 0.62,
      },
      {
        id: 'front_right',
        nx: 0.956,
        ny: 0.792,
        radiusXRatio: 0.062,
        radiusYRatio: 0.029,
        contactStrength: 0.9,
        castWeight: 0.85,
      },
    ],
    underBodyOcclusion: {
      nx: 0.5,
      ny: 0.83,
      rxRatio: 0.45,
      ryRatio: 0.11,
      alpha: 0.16,
    },
    canopyCast: {
      nx: 0.51,
      ny: 0.838,
      rxRatio: 0.47,
      ryRatio: 0.12,
      alpha: 0.13,
      lengthRatio: 0.14,
    },
  },

  plant_rubber: {
    id: 'plant_rubber',
    // Original aspect 622x921 (0.675). Saucer base spans nx=[0.299..0.699] (center 0.499, width 0.40).
    canonicalFitWidth: 88,
    canonicalFitHeight: 130,
    contactOriginX: 0.499,
    contactOriginY: 0.954,
    highestFootNy: 0.918,
    lowestFootNy: 0.989,
    halfFootprintRatioX: 0.24,
    footprintDepthRatioY: 0.08,
    isCircularBase: true,
    footContacts: [
      {
        id: 'saucer_center',
        nx: 0.499,
        ny: 0.96,
        radiusXRatio: 0.225,
        radiusYRatio: 0.068,
        contactStrength: 1.0,
        castWeight: 0.95,
      },
      {
        id: 'saucer_front_rim',
        nx: 0.499,
        ny: 0.982,
        radiusXRatio: 0.185,
        radiusYRatio: 0.036,
        contactStrength: 0.92,
        castWeight: 0.4,
      },
    ],
    underBodyOcclusion: {
      nx: 0.5,
      ny: 0.962,
      rxRatio: 0.32,
      ryRatio: 0.105,
      alpha: 0.19,
    },
    canopyCast: {
      nx: 0.52,
      ny: 0.964,
      rxRatio: 0.42,
      ryRatio: 0.135,
      alpha: 0.14,
      lengthRatio: 0.24,
    },
  },

  plant_monstera: {
    id: 'plant_monstera',
    // Original aspect 679x906 (0.749). Terracotta saucer spans nx=[0.287..0.686] (center 0.487, width 0.40).
    canonicalFitWidth: 134,
    canonicalFitHeight: 178,
    contactOriginX: 0.487,
    contactOriginY: 0.952,
    highestFootNy: 0.916,
    lowestFootNy: 0.989,
    halfFootprintRatioX: 0.24,
    footprintDepthRatioY: 0.08,
    isCircularBase: true,
    footContacts: [
      {
        id: 'saucer_center',
        nx: 0.487,
        ny: 0.958,
        radiusXRatio: 0.22,
        radiusYRatio: 0.068,
        contactStrength: 1.0,
        castWeight: 0.95,
      },
      {
        id: 'saucer_front_rim',
        nx: 0.487,
        ny: 0.982,
        radiusXRatio: 0.18,
        radiusYRatio: 0.036,
        contactStrength: 0.94,
        castWeight: 0.4,
      },
    ],
    underBodyOcclusion: {
      nx: 0.49,
      ny: 0.96,
      rxRatio: 0.31,
      ryRatio: 0.105,
      alpha: 0.2,
    },
    canopyCast: {
      nx: 0.51,
      ny: 0.962,
      rxRatio: 0.44,
      ryRatio: 0.14,
      alpha: 0.145,
      lengthRatio: 0.22,
    },
  },

  tabletop_condiments: {
    id: 'tabletop_condiments',
    canonicalFitWidth: 34,
    canonicalFitHeight: 34,
    contactOriginX: 0.5,
    contactOriginY: 0.88,
    highestFootNy: 0.78,
    lowestFootNy: 0.96,
    halfFootprintRatioX: 0.38,
    footprintDepthRatioY: 0.18,
    isCircularBase: true,
    footContacts: [
      {
        id: 'caddy_base',
        nx: 0.5,
        ny: 0.9,
        radiusXRatio: 0.4,
        radiusYRatio: 0.14,
        contactStrength: 0.88,
        castWeight: 0.5,
      },
    ],
    underBodyOcclusion: {
      nx: 0.5,
      ny: 0.9,
      rxRatio: 0.46,
      ryRatio: 0.18,
      alpha: 0.18,
    },
    canopyCast: {
      nx: 0.54,
      ny: 0.91,
      rxRatio: 0.48,
      ryRatio: 0.18,
      alpha: 0.12,
      lengthRatio: 0.18,
    },
  },

  tabletop_chai: {
    id: 'tabletop_chai',
    canonicalFitWidth: 28,
    canonicalFitHeight: 28,
    contactOriginX: 0.5,
    contactOriginY: 0.88,
    highestFootNy: 0.78,
    lowestFootNy: 0.96,
    halfFootprintRatioX: 0.38,
    footprintDepthRatioY: 0.18,
    isCircularBase: true,
    footContacts: [
      {
        id: 'saucer_base',
        nx: 0.5,
        ny: 0.9,
        radiusXRatio: 0.38,
        radiusYRatio: 0.13,
        contactStrength: 0.85,
        castWeight: 0.45,
      },
    ],
    underBodyOcclusion: {
      nx: 0.5,
      ny: 0.9,
      rxRatio: 0.44,
      ryRatio: 0.16,
      alpha: 0.16,
    },
    canopyCast: {
      nx: 0.54,
      ny: 0.91,
      rxRatio: 0.45,
      ryRatio: 0.16,
      alpha: 0.11,
      lengthRatio: 0.16,
    },
  },
};

export function getGroundingProfile(
  profileId: GroundingProfileId,
): FurnitureAssetGroundingProfile {
  return FURNITURE_GROUNDING_PROFILES[profileId];
}

export interface WorldFootContactPoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly contactStrength: number;
}

/**
 * Projects an asset's normalized foot-contact coordinates into 1280x720 stage space
 * given its floor-contact anchor `(worldX, worldY)` and rendered display dimensions.
 */
export function computeFootContactWorldPoints(
  worldX: number,
  worldY: number,
  displayWidth: number,
  displayHeight: number,
  profile: FurnitureAssetGroundingProfile,
  flipX = false,
): readonly WorldFootContactPoint[] {
  const originX = flipX ? 1 - profile.contactOriginX : profile.contactOriginX;
  const topLeftX = worldX - displayWidth * originX;
  const topLeftY = worldY - displayHeight * profile.contactOriginY;

  return profile.footContacts.map((pt) => {
    const nx = flipX ? 1 - pt.nx : pt.nx;
    return {
      id: pt.id,
      x: Math.round((topLeftX + nx * displayWidth) * 10) / 10,
      y: Math.round((topLeftY + pt.ny * displayHeight) * 10) / 10,
      contactStrength: pt.contactStrength,
    };
  });
}

/**
 * Returns the exact stage Y coordinates of the rear-most and front-most feet
 * touching the floor so placement & clamping keep every single leg on the floor tiles.
 */
export function computeFootprintVerticalSpan(
  worldY: number,
  displayHeight: number,
  profile: FurnitureAssetGroundingProfile,
): { readonly rearFootY: number; readonly frontFootY: number } {
  const topY = worldY - displayHeight * profile.contactOriginY;
  return {
    rearFootY: Math.round((topY + profile.highestFootNy * displayHeight) * 10) / 10,
    frontFootY: Math.round((topY + profile.lowestFootNy * displayHeight) * 10) / 10,
  };
}
