/**
 * Authoritative architectural surface geometry & projective perspective math
 * for Good Fuchka, Great Fuchka (`interior_shell_master.png`, 2720x1530 native
 * mapped cleanly to 1280x720 unshifted logical shell coordinates).
 *
 * Design principles (Task 017.5):
 * - Wall boundaries are authored explicitly from the real timber-framed wall bays,
 *   back-wall spandrels, and window jamb reveals — NEVER inferred from pixel color
 *   or peeling-plaster HSV heuristics.
 * - Structural timber (ceiling beams, wall-plates, vertical studs, horizontal mid-rails,
 *   5 main structural posts, 8 curved corbels, door/window frames, mullions, wainscoting,
 *   and baseboards) is explicitly excluded and tested for zero leakage.
 * - Receding wall planes (left wall, right wall, window reveals) and the receding floor
 *   plane each carry exact 2D projective homographies so wallpaper motifs, vertical
 *   beadboard grooves, and floor tiles obey the room's true 1-point perspective.
 */

export const NATIVE_SHELL_WIDTH = 2720;
export const NATIVE_SHELL_HEIGHT = 1530;
export const LOGICAL_SHELL_WIDTH = 1280;
export const LOGICAL_SHELL_HEIGHT = 720;

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export type WallPlaneId =
  | 'left_wall'
  | 'right_wall'
  | 'back_wall'
  | 'reveal_left'
  | 'reveal_right';

/** Plane code encoded in the green channel of `wall_plaster_mask.png` (value = planeCode * 40). */
export const WALL_PLANE_CODE: Readonly<Record<WallPlaneId, number>> = {
  left_wall: 1,
  right_wall: 2,
  back_wall: 3,
  reveal_left: 4,
  reveal_right: 5,
};

export function decodeWallPlaneFromGreen(greenChannel: number): WallPlaneId | null {
  if (greenChannel < 20) return null;
  const code = Math.round(greenChannel / 40);
  if (code === 1) return 'left_wall';
  if (code === 2) return 'right_wall';
  if (code === 3) return 'back_wall';
  if (code === 4) return 'reveal_left';
  if (code === 5) return 'reveal_right';
  return null;
}

export interface AuthoredWallPanel {
  readonly id: string;
  readonly label: string;
  readonly planeId: WallPlaneId;
  /** Clockwise polygon in unshifted 1280x720 shell coordinates. */
  readonly polygon: readonly Vec2[];
}

export interface ProtectedStructureRegion {
  readonly id: string;
  readonly label: string;
  readonly polygon: readonly Vec2[];
}

export function logicalToNativeShell(pt: Vec2): Vec2 {
  return {
    x: (pt.x / LOGICAL_SHELL_WIDTH) * NATIVE_SHELL_WIDTH,
    y: (pt.y / LOGICAL_SHELL_HEIGHT) * NATIVE_SHELL_HEIGHT,
  };
}

/**
 * All 19 authored wall-backing panels inside Maple Row's timber-framed architecture.
 * Covering these panels completely ensures every selected wall finish (wallpaper,
 * beadboard, limewash) fills each architectural wall bay cleanly edge-to-edge while
 * structural timber studs, rails, posts, beams, corbels, and frames stand cleanly in front.
 */
export const AUTHORED_WALL_PANELS: readonly AuthoredWallPanel[] = [
  // =========================================================================
  // LEFT SIDE WALL (6 timber-framed recessed wall bays receding into depth)
  // Vertical studs at x=27..43 and x=79..93; corner post begins at x=134;
  // Horizontal mid-rail splits upper & lower tiers; curved corbel brackets top-inner corner.
  // =========================================================================
  {
    id: 'left_outer_upper',
    label: 'Left Wall Outer Upper Bay',
    planeId: 'left_wall',
    polygon: [
      { x: 0, y: 136 },
      { x: 26, y: 150 },
      { x: 26, y: 371 },
      { x: 0, y: 376 },
    ],
  },
  {
    id: 'left_outer_lower',
    label: 'Left Wall Outer Lower Bay',
    planeId: 'left_wall',
    polygon: [
      { x: 0, y: 391 },
      { x: 26, y: 387 },
      { x: 26, y: 606 },
      { x: 0, y: 618 },
    ],
  },
  {
    id: 'left_mid_upper',
    label: 'Left Wall Middle Upper Bay',
    planeId: 'left_wall',
    polygon: [
      { x: 44, y: 159 },
      { x: 78, y: 175 },
      { x: 78, y: 360 },
      { x: 44, y: 362 },
    ],
  },
  {
    id: 'left_mid_lower',
    label: 'Left Wall Middle Lower Bay',
    planeId: 'left_wall',
    polygon: [
      { x: 44, y: 379 },
      { x: 78, y: 377 },
      { x: 78, y: 589 },
      { x: 44, y: 601 },
    ],
  },
  {
    id: 'left_inner_upper',
    label: 'Left Wall Inner Upper Bay (below curved corbel)',
    planeId: 'left_wall',
    polygon: [
      { x: 94, y: 194 },
      { x: 103, y: 208 },
      { x: 114, y: 228 },
      { x: 124, y: 250 },
      { x: 132, y: 266 },
      { x: 132, y: 375 },
      { x: 94, y: 372 },
    ],
  },
  {
    id: 'left_inner_lower',
    label: 'Left Wall Inner Lower Bay',
    planeId: 'left_wall',
    polygon: [
      { x: 94, y: 389 },
      { x: 132, y: 391 },
      { x: 132, y: 572 },
      { x: 94, y: 585 },
    ],
  },

  // =========================================================================
  // RIGHT SIDE WALL (6 timber-framed recessed wall bays, symmetric perspective)
  // Corner post ends at x=1146; vertical studs at x=1187..1200 and x=1236..1253.
  // =========================================================================
  {
    id: 'right_inner_upper',
    label: 'Right Wall Inner Upper Bay (below curved corbel)',
    planeId: 'right_wall',
    polygon: [
      { x: 1148, y: 266 },
      { x: 1156, y: 250 },
      { x: 1166, y: 228 },
      { x: 1177, y: 208 },
      { x: 1186, y: 194 },
      { x: 1186, y: 372 },
      { x: 1148, y: 375 },
    ],
  },
  {
    id: 'right_inner_lower',
    label: 'Right Wall Inner Lower Bay',
    planeId: 'right_wall',
    polygon: [
      { x: 1148, y: 391 },
      { x: 1186, y: 389 },
      { x: 1186, y: 585 },
      { x: 1148, y: 572 },
    ],
  },
  {
    id: 'right_mid_upper',
    label: 'Right Wall Middle Upper Bay',
    planeId: 'right_wall',
    polygon: [
      { x: 1202, y: 175 },
      { x: 1236, y: 159 },
      { x: 1236, y: 363 },
      { x: 1202, y: 361 },
    ],
  },
  {
    id: 'right_mid_lower',
    label: 'Right Wall Middle Lower Bay',
    planeId: 'right_wall',
    polygon: [
      { x: 1202, y: 379 },
      { x: 1236, y: 381 },
      { x: 1236, y: 601 },
      { x: 1202, y: 589 },
    ],
  },
  {
    id: 'right_outer_upper',
    label: 'Right Wall Outer Upper Bay',
    planeId: 'right_wall',
    polygon: [
      { x: 1254, y: 150 },
      { x: 1280, y: 136 },
      { x: 1280, y: 374 },
      { x: 1254, y: 369 },
    ],
  },
  {
    id: 'right_outer_lower',
    label: 'Right Wall Outer Lower Bay',
    planeId: 'right_wall',
    polygon: [
      { x: 1254, y: 386 },
      { x: 1280, y: 389 },
      { x: 1280, y: 618 },
      { x: 1254, y: 606 },
    ],
  },

  // =========================================================================
  // BACK-WALL UPPER SPANDRELS (4 plaster headers below ceiling beam & corbels)
  // =========================================================================
  {
    id: 'back_spandrel_door',
    label: 'Back Wall Spandrel Above Doorway',
    planeId: 'back_wall',
    polygon: [
      { x: 176, y: 181 },
      { x: 299, y: 181 },
      { x: 299, y: 211 },
      { x: 176, y: 211 },
    ],
  },
  {
    id: 'back_spandrel_left',
    label: 'Back Wall Spandrel Above Left Window Bay',
    planeId: 'back_wall',
    polygon: [
      { x: 392, y: 181 },
      { x: 513, y: 181 },
      { x: 529, y: 196 },
      { x: 543, y: 212 },
      { x: 552, y: 226 },
      { x: 356, y: 226 },
      { x: 366, y: 210 },
      { x: 379, y: 194 },
    ],
  },
  {
    id: 'back_spandrel_center',
    label: 'Back Wall Spandrel Above Center Window Bay',
    planeId: 'back_wall',
    polygon: [
      { x: 655, y: 181 },
      { x: 791, y: 181 },
      { x: 808, y: 195 },
      { x: 822, y: 211 },
      { x: 833, y: 226 },
      { x: 612, y: 226 },
      { x: 625, y: 210 },
      { x: 640, y: 194 },
    ],
  },
  {
    id: 'back_spandrel_right',
    label: 'Back Wall Spandrel Above Right Window Bay',
    planeId: 'back_wall',
    polygon: [
      { x: 934, y: 181 },
      { x: 1055, y: 181 },
      { x: 1072, y: 195 },
      { x: 1087, y: 210 },
      { x: 1102, y: 228 },
      { x: 1078, y: 227 },
      { x: 891, y: 226 },
      { x: 904, y: 210 },
      { x: 919, y: 194 },
    ],
  },

  // =========================================================================
  // WINDOW BAY PLASTER JAMB REVEALS (3 sunlit vertical plaster cheeks)
  // =========================================================================
  {
    id: 'reveal_center_left',
    label: 'Center Window Left Plaster Reveal',
    planeId: 'reveal_left',
    polygon: [
      { x: 603, y: 232 },
      { x: 612, y: 235 },
      { x: 612, y: 503 },
      { x: 603, y: 507 },
    ],
  },
  {
    id: 'reveal_center_right',
    label: 'Center Window Right Plaster Reveal',
    planeId: 'reveal_right',
    polygon: [
      { x: 833, y: 235 },
      { x: 843, y: 232 },
      { x: 843, y: 507 },
      { x: 833, y: 504 },
    ],
  },
  {
    id: 'reveal_right_jamb',
    label: 'Right Window Wide Sunlit Plaster Reveal',
    planeId: 'reveal_right',
    polygon: [
      { x: 1078, y: 229 },
      { x: 1105, y: 231 },
      { x: 1105, y: 511 },
      { x: 1078, y: 506 },
    ],
  },
] as const;

/**
 * Protected structural architecture polygons — MUST maintain near-zero wall material alpha.
 * Used both for QA visualization (`wall_structure_protection.png`) and automated unit tests.
 */
export const PROTECTED_STRUCTURE_REGIONS: readonly ProtectedStructureRegion[] = [
  // Ceiling rafters & beams
  {
    id: 'ceiling_timber_beams',
    label: 'Ceiling Timber Rafters & Header Beam',
    polygon: [
      { x: 0, y: 0 },
      { x: 1280, y: 0 },
      { x: 1280, y: 126 },
      { x: 1130, y: 172 },
      { x: 150, y: 172 },
      { x: 0, y: 126 },
    ],
  },
  // Left wall vertical timber studs & mid-rail
  {
    id: 'left_stud_1',
    label: 'Left Wall Front Timber Stud',
    polygon: [
      { x: 28, y: 152 },
      { x: 42, y: 157 },
      { x: 42, y: 602 },
      { x: 28, y: 606 },
    ],
  },
  {
    id: 'left_stud_2',
    label: 'Left Wall Rear Timber Stud',
    polygon: [
      { x: 80, y: 176 },
      { x: 92, y: 180 },
      { x: 92, y: 586 },
      { x: 80, y: 589 },
    ],
  },
  {
    id: 'left_mid_rail',
    label: 'Left Wall Horizontal Mid-Rail',
    polygon: [
      { x: 0, y: 378 },
      { x: 26, y: 373 },
      { x: 44, y: 365 },
      { x: 78, y: 363 },
      { x: 94, y: 375 },
      { x: 132, y: 378 },
      { x: 132, y: 388 },
      { x: 94, y: 386 },
      { x: 78, y: 374 },
      { x: 44, y: 376 },
      { x: 26, y: 384 },
      { x: 0, y: 388 },
    ],
  },
  // Right wall vertical timber studs & mid-rail
  {
    id: 'right_stud_1',
    label: 'Right Wall Front Timber Stud',
    polygon: [
      { x: 1238, y: 157 },
      { x: 1252, y: 152 },
      { x: 1252, y: 606 },
      { x: 1238, y: 602 },
    ],
  },
  {
    id: 'right_stud_2',
    label: 'Right Wall Rear Timber Stud',
    polygon: [
      { x: 1188, y: 180 },
      { x: 1200, y: 176 },
      { x: 1200, y: 589 },
      { x: 1188, y: 586 },
    ],
  },
  {
    id: 'right_mid_rail',
    label: 'Right Wall Horizontal Mid-Rail',
    polygon: [
      { x: 1148, y: 378 },
      { x: 1186, y: 375 },
      { x: 1202, y: 364 },
      { x: 1236, y: 366 },
      { x: 1254, y: 372 },
      { x: 1280, y: 377 },
      { x: 1280, y: 386 },
      { x: 1254, y: 383 },
      { x: 1236, y: 378 },
      { x: 1202, y: 376 },
      { x: 1186, y: 386 },
      { x: 1148, y: 388 },
    ],
  },
  // Five structural vertical timber posts
  {
    id: 'post_far_left',
    label: 'Far-Left Corner Structural Post',
    polygon: [
      { x: 138, y: 180 },
      { x: 171, y: 180 },
      { x: 171, y: 579 },
      { x: 138, y: 579 },
    ],
  },
  {
    id: 'post_door_right',
    label: 'Doorway-Right Structural Post',
    polygon: [
      { x: 304, y: 180 },
      { x: 332, y: 180 },
      { x: 332, y: 580 },
      { x: 304, y: 580 },
    ],
  },
  {
    id: 'post_center_left',
    label: 'Center-Left Main Timber Column',
    polygon: [
      { x: 568, y: 180 },
      { x: 599, y: 180 },
      { x: 599, y: 581 },
      { x: 568, y: 581 },
    ],
  },
  {
    id: 'post_center_right',
    label: 'Center-Right Main Timber Column',
    polygon: [
      { x: 848, y: 180 },
      { x: 881, y: 180 },
      { x: 881, y: 581 },
      { x: 848, y: 581 },
    ],
  },
  {
    id: 'post_far_right',
    label: 'Far-Right Corner Structural Post',
    polygon: [
      { x: 1110, y: 180 },
      { x: 1143, y: 180 },
      { x: 1143, y: 579 },
      { x: 1110, y: 579 },
    ],
  },
  // Door frame & wooden wainscoting benches beneath all 3 bays
  {
    id: 'door_frame_and_mullions',
    label: 'Storefront Door Frame',
    polygon: [
      { x: 180, y: 215 },
      { x: 297, y: 215 },
      { x: 297, y: 573 },
      { x: 180, y: 573 },
    ],
  },
  {
    id: 'window_wainscoting_benches',
    label: 'Lower Window Wainscoting & Sills',
    polygon: [
      { x: 336, y: 515 },
      { x: 1104, y: 515 },
      { x: 1104, y: 575 },
      { x: 336, y: 575 },
    ],
  },
] as const;

/**
 * Measured piecewise floor top boundary (unshifted 1280x720 shell coordinates)
 * tracing left diagonal baseboard, doorway threshold, 5 timber column bases,
 * 3 wainscoting plinths, and right diagonal baseboard.
 */
export function getTracedFloorTopY(x: number): number {
  if (x < 138) {
    return 628.0 - (x / 138) * (628.0 - 581.5);
  }
  if (x > 1142) {
    return 581.5 + ((x - 1142) / 138) * (628.0 - 581.5);
  }
  if (x >= 138 && x <= 174) return 581.5; // far-left corner post base
  if (x >= 174 && x <= 298) return 576.5; // doorway threshold
  if (x >= 298 && x <= 334) return 583.0; // door-right post base
  if (x >= 563 && x <= 604) return 583.0; // center-left post base
  if (x >= 845 && x <= 885) return 583.0; // center-right post base
  if (x >= 1106 && x <= 1142) return 582.0; // far-right corner post base
  return 578.0; // wainscoting plinth across all 3 bays
}

/**
 * True measured 1-point vanishing point in unshifted 1280x720 shell coordinates.
 * Derived directly from the intersection of the left & right diagonal baseboards
 * and interior floorboard perspective lines in `interior_shell_master.png`.
 */
export const MEASURED_VANISHING_POINT: Vec2 = { x: 640, y: 397 };

/**
 * 3x3 Projective Homography Matrix (row-major 9 floats) mapping destination
 * screen coordinates `(x, y)` -> material texture plane coordinates `(u, v)`.
 */
export type Homography3x3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/**
 * Solves exact 2D projective homography `H` mapping 4 screen-space quad corners
 * `src[0..3]` -> 4 texture-plane corners `dst[0..3]` via Gaussian elimination.
 */
export function solveQuadHomography(
  src: readonly [Vec2, Vec2, Vec2, Vec2],
  dst: readonly [Vec2, Vec2, Vec2, Vec2],
): Homography3x3 {
  // 8x8 linear system A * h = b for h0..h7 (with h8 = 1)
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]!;
    const { x: u, y: v } = dst[i]!;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  // Partial-pivot Gaussian elimination
  for (let col = 0; col < 8; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col]![col]!);
    for (let r = col + 1; r < 8; r++) {
      const val = Math.abs(A[r]![col]!);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmpA = A[col]!;
      A[col] = A[pivotRow]!;
      A[pivotRow] = tmpA;
      const tmpB = b[col]!;
      b[col] = b[pivotRow]!;
      b[pivotRow] = tmpB;
    }

    const pivot = A[col]![col]!;
    if (Math.abs(pivot) < 1e-12) {
      return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    }

    for (let r = col + 1; r < 8; r++) {
      const factor = A[r]![col]! / pivot;
      for (let c = col; c < 8; c++) {
        A[r]![c]! -= factor * A[col]![c]!;
      }
      b[r]! -= factor * b[col]!;
    }
  }

  const h = new Array<number>(8).fill(0);
  for (let r = 7; r >= 0; r--) {
    let sum = b[r]!;
    for (let c = r + 1; c < 8; c++) {
      sum -= A[r]![c]! * h[c]!;
    }
    h[r] = sum / A[r]![r]!;
  }

  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
}

export function applyHomography(
  H: Homography3x3,
  x: number,
  y: number,
): readonly [number, number] {
  const denom = H[6] * x + H[7] * y + H[8];
  const inv = Math.abs(denom) > 1e-8 ? 1 / denom : 1;
  return [(H[0] * x + H[1] * y + H[2]) * inv, (H[3] * x + H[4] * y + H[5]) * inv];
}

/**
 * Builds calibrated per-plane perspective homographies mapping screen coordinates
 * on each architectural wall plane into continuous world-metric texture UVs.
 *
 * Notice:
 * - Left & right side walls use the true perspective trapezoids bounded by the
 *   ceiling wall-plate and diagonal baseboard so vertical beadboard grooves stay
 *   strictly vertical and converge naturally in spacing into the room!
 * - Back-wall spandrels share a single continuous front-parallel UV plane so
 *   wallpaper patterns never jump or rescale between bays.
 * - Sunlit window jamb reveals use matched recessed side-plane UVs.
 */
export function buildWallPlaneHomographies(
  tileRepeatUnitsPerMeter = 1,
): Readonly<Record<WallPlaneId, Homography3x3>> {
  const s = tileRepeatUnitsPerMeter;
  // Back wall spans ~930px across 3.8m width and ~400px full wall height (1.0 unit ~ 200px)
  const backScale = (1 / 205) * s;

  return {
    // Left side wall trapezoid: x=0 (foreground, height 490px) -> x=136 (back corner, height 392px)
    // World width of visible side wall ≈ 1.45 tiles; world height ≈ 2.25 tiles
    left_wall: solveQuadHomography(
      [
        { x: 0, y: 132 },
        { x: 136, y: 180 },
        { x: 136, y: 580 },
        { x: 0, y: 626 },
      ],
      [
        { x: 0, y: 0 },
        { x: 1.55 * s, y: 0 },
        { x: 1.55 * s, y: 2.25 * s },
        { x: 0, y: 2.25 * s },
      ],
    ),
    // Right side wall trapezoid (exact perspective mirror of left wall)
    right_wall: solveQuadHomography(
      [
        { x: 1144, y: 180 },
        { x: 1280, y: 132 },
        { x: 1280, y: 626 },
        { x: 1144, y: 580 },
      ],
      [
        { x: 0, y: 0 },
        { x: 1.55 * s, y: 0 },
        { x: 1.55 * s, y: 2.25 * s },
        { x: 0, y: 2.25 * s },
      ],
    ),
    // Back wall front-parallel plane (zero distortion, continuous across all 4 spandrels)
    back_wall: [backScale, 0, -176 * backScale, 0, backScale, -180 * backScale, 0, 0, 1],
    // Center-left recessed window jamb reveal (angled gently toward exterior)
    reveal_left: solveQuadHomography(
      [
        { x: 602, y: 224 },
        { x: 614, y: 234 },
        { x: 614, y: 502 },
        { x: 602, y: 510 },
      ],
      [
        { x: 0, y: 0.22 * s },
        { x: 0.24 * s, y: 0.22 * s },
        { x: 0.24 * s, y: 1.62 * s },
        { x: 0, y: 1.62 * s },
      ],
    ),
    // Right-facing recessed window jamb reveals (center-right & wide sunlit right jamb)
    reveal_right: solveQuadHomography(
      [
        { x: 1078, y: 228 },
        { x: 1107, y: 230 },
        { x: 1107, y: 512 },
        { x: 1078, y: 502 },
      ],
      [
        { x: 0, y: 0.22 * s },
        { x: 0.34 * s, y: 0.22 * s },
        { x: 0.34 * s, y: 1.62 * s },
        { x: 0, y: 1.62 * s },
      ],
    ),
  };
}

/** Point-in-polygon ray-casting test (shared by mask script & automated unit tests). */
export function pointInPolygon(x: number, y: number, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]!.x;
    const yi = poly[i]!.y;
    const xj = poly[j]!.x;
    const yj = poly[j]!.y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
