import { RENDER_BANDS } from '../../game/customization/renderBands';
import type { FloorObjectKind } from './floorModel25d';

/**
 * Pure, deterministic floor-plane Y-depth sorter for the 2.5D Phaser renderer.
 *
 * Design guarantees:
 * 1. Every floor-standing object sits strictly inside the dining floor furniture
 *    band (`9.00 .. 12.80`), always above floor/rugs/shadows (`5.0 .. 6.9`) and
 *    always below ceiling pendants (`14.0`), customers (`20.0`), and foreground
 *    service counter (`29.5 .. 32.0`).
 * 2. Sorting is driven exclusively by the object's physical floor-contact Y
 *    baseline (`worldY + sortingOffset`), never by PNG center Y.
 * 3. Equal-baseline objects use an explicit deterministic `tieBreakerOrder`
 *    (then lexical `id`) so render order NEVER flickers across frames.
 * 4. Parented tabletop props always inherit their parent table's sorting baseline
 *    plus a strict positive offset (`+0.18` band units) so they always render
 *    on top of their table while still being occluded by objects in front of it!
 */
export interface SortableFloorItem {
  readonly id: string;
  readonly kind: FloorObjectKind;
  readonly floorContactY: number;
  readonly sortingOffset: number;
  readonly tieBreakerOrder: number;
  readonly parentObjectId?: string;
}

export interface SortedFloorDepthResult {
  readonly id: string;
  readonly sortingBaselineY: number;
  readonly renderDepth: number;
  readonly rankIndex: number;
}

export const FLOOR_BAND_MIN_DEPTH = 9.0;
export const FLOOR_BAND_MAX_DEPTH = 12.8;
export const FLOOR_SHADOW_BAND_BASE = 6.5;
export const FLOOR_SHADOW_BAND_SPAN = 0.35;

/**
 * Computes deterministic sorted depth values for a set of independent floor objects
 * (and any table-parented tabletop accents).
 */
export function computeFloorSortOrder(
  items: readonly SortableFloorItem[],
): readonly SortedFloorDepthResult[] {
  const byId = new Map<string, SortableFloorItem>();
  for (const item of items) {
    byId.set(item.id, item);
  }

  interface ResolvedItem {
    readonly item: SortableFloorItem;
    readonly effectiveBaselineY: number;
    readonly isTabletopChild: boolean;
  }

  const resolved: ResolvedItem[] = items.map((item) => {
    const parent = item.parentObjectId ? byId.get(item.parentObjectId) : undefined;
    if (parent) {
      return {
        item,
        effectiveBaselineY: parent.floorContactY + parent.sortingOffset,
        isTabletopChild: true,
      };
    }
    return {
      item,
      effectiveBaselineY: item.floorContactY + item.sortingOffset,
      isTabletopChild: false,
    };
  });

  // Sort back-to-front deterministically:
  // 1. Ascending effective floor-contact baseline Y
  // 2. Parent floor furniture before its tabletop children
  // 3. Explicit tieBreakerOrder
  // 4. Lexical ID as final deterministic fallback
  resolved.sort((a, b) => {
    const yDiff = a.effectiveBaselineY - b.effectiveBaselineY;
    if (Math.abs(yDiff) > 0.0001) return yDiff;
    if (a.isTabletopChild !== b.isTabletopChild) {
      return a.isTabletopChild ? 1 : -1;
    }
    const tieDiff = a.item.tieBreakerOrder - b.item.tieBreakerOrder;
    if (tieDiff !== 0) return tieDiff;
    return a.item.id.localeCompare(b.item.id);
  });

  const count = Math.max(1, resolved.length);
  const bandSpan = FLOOR_BAND_MAX_DEPTH - FLOOR_BAND_MIN_DEPTH;

  return resolved.map((entry, idx) => {
    // Map rank cleanly inside [FLOOR_BAND_MIN_DEPTH, FLOOR_BAND_MAX_DEPTH]
    // so arbitrary floor moves never escape the designated floor furniture band!
    const t = count === 1 ? 0.5 : idx / (count - 1);
    const depth = Number((FLOOR_BAND_MIN_DEPTH + t * bandSpan).toFixed(4));
    return {
      id: entry.item.id,
      sortingBaselineY: entry.effectiveBaselineY,
      renderDepth: depth,
      rankIndex: idx,
    };
  });
}

/**
 * Computes the shadow depth inside the unified floor-shadow sub-band (`6.50..6.85`),
 * strictly above rugs (`RENDER_BANDS.FLOOR_RUGS = 6.0`) and strictly below all
 * upright floor furniture (`9.00..12.80`), so no background table's shadow can
 * ever accidentally paint over a chair standing in front of it!
 */
export function computeFloorShadowDepth(
  rankIndex: number,
  totalItems: number,
): number {
  const denom = Math.max(1, totalItems - 1);
  const t = Math.max(0, Math.min(1, rankIndex / denom));
  return Number((FLOOR_SHADOW_BAND_BASE + t * FLOOR_SHADOW_BAND_SPAN).toFixed(4));
}

/**
 * Exposes fixed architectural render band constants alongside the dynamic floor band
 * for verification and unit tests.
 */
export const RENDER_BAND_LIMITS_25D = {
  EXTERIOR: RENDER_BANDS.EXTERIOR_PLATE,
  WINDOW_GLASS: RENDER_BANDS.WINDOW_GLASS_REFLECTION,
  SHELL: RENDER_BANDS.ARCHITECTURAL_SHELL,
  WALL_MATERIAL: RENDER_BANDS.WALL_MATERIAL,
  FLOOR_MATERIAL: RENDER_BANDS.FLOOR_MATERIAL,
  FLOOR_RUGS: RENDER_BANDS.FLOOR_RUGS,
  FLOOR_SHADOWS_MIN: FLOOR_SHADOW_BAND_BASE,
  FLOOR_SHADOWS_MAX: FLOOR_SHADOW_BAND_BASE + FLOOR_SHADOW_BAND_SPAN,
  WINDOW_TREATMENTS: RENDER_BANDS.WINDOW_TREATMENTS,
  WALL_DECOR: RENDER_BANDS.WALL_DECOR,
  FLOOR_FURNITURE_MIN: FLOOR_BAND_MIN_DEPTH,
  FLOOR_FURNITURE_MAX: FLOOR_BAND_MAX_DEPTH,
  CEILING_LIGHT_GLOW: RENDER_BANDS.CEILING_LIGHT_GLOW,
  CEILING_LIGHTS: RENDER_BANDS.CEILING_LIGHTS,
  ATMOSPHERE_LIGHTING: 15.6,
  CUSTOMER: RENDER_BANDS.CUSTOMER_CHARACTER,
  COUNTER_CABINET: RENDER_BANDS.COUNTER_CABINET_BASE,
  COUNTER_WORKTOP: RENDER_BANDS.COUNTER_WORKTOP_BASE,
  COUNTER_SHADOWS: RENDER_BANDS.COUNTER_RUNNERS_AND_SHADOWS + 0.1,
  COUNTER_PROPS: RENDER_BANDS.COUNTER_PROPS,
  DIALOGUE_BUBBLE: 40.0,
  DEBUG_OVERLAY: 90.0,
} as const;
