/**
 * Single authoritative depth-ordering specification for Maple Row interior rendering.
 * Replaces scattered magic depth numbers across RestaurantBackdrop, restaurantAnchors,
 * and CounterView with explicit, documented render bands.
 *
 * Phaser 4 Canvas/WebGL renders GameObjects in ascending `depth` order.
 * Every grounded dining-room floor object computes its depth within `FLOOR_FURNITURE_MIN..MAX`
 * from its actual floor-contact Y baseline so front objects naturally occlude rear objects
 * while staying strictly behind the foreground service counter band.
 */
export const RENDER_BANDS = {
  /** 1. Dynamic Maple Row exterior plate behind true alpha door & window cutouts. */
  EXTERIOR_PLATE: 1.0,
  /** 2. Translucent window glass glazing & reflections (strictly behind structural frames). */
  WINDOW_GLASS_REFLECTION: 2.0,
  /** 3. Approved interior_shell_master.png (beams, timber posts, studs, corbels, mullions, trim). */
  ARCHITECTURAL_SHELL: 3.0,
  /** 4. Authored-plane perspective wall material composite (clipped strictly inside structural frames). */
  WALL_MATERIAL: 4.0,
  /** 5. Calibrated perspective-projected floor material composite (clipped inside baseboard/posts). */
  FLOOR_MATERIAL: 5.0,
  /** 6. Flat floor textiles & rugs beneath furniture shadows. */
  FLOOR_RUGS: 6.0,
  /** 7. Window treatments mounted per windowMountStyle inside bay openings. */
  WINDOW_TREATMENTS: 7.0,
  /** 8. Wall-mounted decor, chalkboard, & wall sconces (fixed wall plane, not Y-sorted). */
  WALL_DECOR: 8.0,
  /** 9.0..12.6 Grounded floor furniture, plants, benches, chairs, tables, shadows & tabletops (Y-sorted). */
  FLOOR_FURNITURE_BASE: 10.0,
  FLOOR_SHADOW_DEPTH_OFFSET: -0.14,
  FLOOR_CHAIR_DEPTH_OFFSET: -0.06,
  FLOOR_BENCH_DEPTH_OFFSET: -0.08,
  FLOOR_PLANT_DEPTH_OFFSET: 0.04,
  FLOOR_TABLETOP_DEPTH_OFFSET: 0.25,
  /** 13.2 Seasonal lintel garlands nestled along upper timber archways behind pendant domes. */
  SEASONAL_GARLANDS: 13.2,
  /** 14.0 Ceiling pendant lights & subtle warm glow pools. */
  CEILING_LIGHT_GLOW: 13.9,
  CEILING_LIGHTS: 14.0,
  /** 16.0 Subtle golden-hour / dusk atmospheric tint (owned by CounterView). */
  DUSK_AMBIENT_TINT: 16.0,
  /** 20.0 CustomerSprite standing at the foreground counter (hidden in Decoration Mode). */
  CUSTOMER_CHARACTER: 20.0,
  /** 29.5..32.0 Foreground continuous service counter: cabinet -> worktop -> shadows -> props. */
  COUNTER_CABINET_BASE: 29.5,
  COUNTER_CABINET_FINISH: 29.6,
  COUNTER_WORKTOP_BASE: 30.0,
  COUNTER_WORKTOP_FINISH: 30.4,
  COUNTER_RUNNERS_AND_SHADOWS: 31.0,
  COUNTER_PROPS: 32.0,
  /** 47.0..48.0 Decoration Mode selection outlines & restrained anchor pins. */
  DECORATION_HIGHLIGHTS: 47.0,
  DECORATION_MARKERS: 48.0,
} as const;
