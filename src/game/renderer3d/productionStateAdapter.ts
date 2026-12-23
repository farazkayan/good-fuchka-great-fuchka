import type {
  AnchorCategoryId,
  AtlasCellCrop,
  RestaurantLayoutData,
  RuntimeCropPart,
  ShadowFootprintKind as CatalogShadowFootprintKind,
  WindowMountStyle,
} from '../customization/customizationTypes';
import type { ExteriorBackdropSelection, ExteriorTimeOfDay } from '../customization/exteriorResolver';
import {
  RESTAURANT_ANCHORS,
  WINDOW_BAY_ANCHOR_IDS,
  isAnchorActiveInLayout,
  resolveAnchorWorldPosition,
  type WindowBayAnchorId,
} from '../customization/restaurantAnchors';
import {
  DEFAULT_SURFACE_ITEMS,
  getCatalogItemById,
} from '../customization/restaurantCatalog';
import {
  MATERIAL_BY_ID,
  WOOD_ARCHITECTURE_THEMES,
} from '../../prototype/restaurant3d/materialCatalog';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  type PrototypeTimeOfDay,
} from '../../prototype/restaurant3d/roomModel';

/**
 * Pure production state adapter and viewport math for the Three.js Restaurant Renderer.
 *
 * Zero DOM or WebGL dependencies — 100% unit-testable under `node:test`.
 */

export type ProductionRendererStatus =
  | 'uninitialized'
  | 'initializing'
  | 'ready'
  | 'fallback_2d'
  | 'disposed';

export type ProductionRendererMode = 'threejs' | 'legacy_2d';

export interface ProductionCurtainBaySpec {
  readonly anchorId: WindowBayAnchorId;
  readonly bayIndex: 0 | 1 | 2;
  readonly itemId: string | null;
  readonly assetUrl: string | null;
  readonly mountStyle: WindowMountStyle | 'none';
}

export interface ProductionAnchorPropSpec {
  readonly anchorId: string;
  readonly category: AnchorCategoryId;
  readonly itemId: string;
  readonly publicUrl: string;
  readonly runtimeCropPart?: RuntimeCropPart;
  readonly atlasCell?: AtlasCellCrop;
  readonly logicalX: number;
  readonly logicalY: number;
  readonly fitWidth: number;
  readonly fitHeight: number;
  readonly scaleAdjust: number;
  readonly offsetY: number;
  readonly flipX: boolean;
  readonly shadowKind: CatalogShadowFootprintKind;
  readonly parentAnchorId?: string;
}

export interface Production3DSceneSnapshot {
  readonly wallMaterialId: string;
  readonly floorMaterialId: string;
  readonly counterMaterialId: string;
  readonly woodThemeId: string;
  readonly exteriorUrl: string;
  readonly timeOfDay: PrototypeTimeOfDay;
  readonly curtains: readonly ProductionCurtainBaySpec[];
  readonly anchorProps: readonly ProductionAnchorPropSpec[];
  readonly surfacesSignature: string;
  readonly exteriorSignature: string;
  readonly curtainsSignature: string;
  readonly propsSignature: string;
}

export interface StageBoxRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ThreeStageViewportLayout {
  readonly leftPx: number;
  readonly topPx: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly canvasTranslateXPx: number;
  readonly visibleInViewport: boolean;
}

const VALID_WOOD_THEME_IDS = new Set(WOOD_ARCHITECTURE_THEMES.map((t) => t.id));

export function resolveWallMaterialId(itemId: string | null | undefined): string {
  if (itemId && MATERIAL_BY_ID.has(itemId)) {
    return itemId;
  }
  return DEFAULT_SURFACE_ITEMS.wall;
}

export function resolveFloorMaterialId(itemId: string | null | undefined): string {
  if (itemId && MATERIAL_BY_ID.has(itemId)) {
    return itemId;
  }
  return DEFAULT_SURFACE_ITEMS.floor;
}

export function resolveCounterMaterialId(itemId: string | null | undefined): string {
  if (itemId && MATERIAL_BY_ID.has(itemId)) {
    return itemId;
  }
  return DEFAULT_SURFACE_ITEMS.counter;
}

/**
 * Maps legacy shop interior decoration selections onto Maple Row's architectural
 * timber themes without overriding the player's Task 017 wall/floor finishes.
 */
export function resolveWoodThemeForLegacyInterior(
  equippedInteriorId?: string | null,
): string {
  if (!equippedInteriorId || equippedInteriorId === 'default') {
    return 'aged_oak';
  }
  if (VALID_WOOD_THEME_IDS.has(equippedInteriorId)) {
    return equippedInteriorId;
  }
  if (equippedInteriorId.includes('walnut') || equippedInteriorId.includes('vintage')) {
    return 'dark_walnut';
  }
  if (equippedInteriorId.includes('forest') || equippedInteriorId.includes('botanical')) {
    return 'heritage_green';
  }
  if (
    equippedInteriorId.includes('jamdani') ||
    equippedInteriorId.includes('heritage') ||
    equippedInteriorId.includes('terracotta')
  ) {
    return 'carved_heritage';
  }
  return 'aged_oak';
}

export function mapExteriorTimeOfDay(
  timeOfDay: ExteriorTimeOfDay,
): PrototypeTimeOfDay {
  return timeOfDay;
}

/**
 * Converts the live gameplay customization layout + exterior backdrop state into
 * an immutable, signature-hashed snapshot for the Three.js production renderer.
 */
export function buildProduction3DSnapshot(
  layout: RestaurantLayoutData,
  exterior: ExteriorBackdropSelection,
  equippedInteriorId?: string | null,
): Production3DSceneSnapshot {
  const wallMaterialId = resolveWallMaterialId(layout.surfaces.wall);
  const floorMaterialId = resolveFloorMaterialId(layout.surfaces.floor);
  const counterMaterialId = resolveCounterMaterialId(layout.surfaces.counter);
  const woodThemeId = resolveWoodThemeForLegacyInterior(equippedInteriorId);
  const timeOfDay = mapExteriorTimeOfDay(exterior.timeOfDay);

  const curtains: ProductionCurtainBaySpec[] = WINDOW_BAY_ANCHOR_IDS.map(
    (anchorId, index) => {
      const bayIndex = index as 0 | 1 | 2;
      const itemId =
        layout.windowGroup.mode === 'linked_all'
          ? layout.windowGroup.linkedItemId
          : (layout.anchors[anchorId] ?? null);
      const item = itemId ? getCatalogItemById(itemId) : null;
      if (!item) {
        return {
          anchorId,
          bayIndex,
          itemId: null,
          assetUrl: null,
          mountStyle: 'none',
        };
      }
      return {
        anchorId,
        bayIndex,
        itemId: item.id,
        assetUrl: item.publicUrl,
        mountStyle: item.windowMountStyle ?? 'full_drapes',
      };
    },
  );

  const anchorProps: ProductionAnchorPropSpec[] = [];
  for (const anchor of RESTAURANT_ANCHORS) {
    if (anchor.category === 'windows') continue;
    if (!isAnchorActiveInLayout(anchor.id, layout)) continue;

    const itemId = layout.anchors[anchor.id] ?? null;
    if (!itemId) continue;

    const item = getCatalogItemById(itemId);
    if (!item) continue;

    const pos = resolveAnchorWorldPosition(anchor);
    const defaultShadow: CatalogShadowFootprintKind =
      anchor.category === 'tables'
        ? 'table_round'
        : anchor.category === 'chairs'
          ? 'chair'
          : anchor.category === 'benches'
            ? 'bench'
            : anchor.category === 'plants'
              ? 'plant'
              : 'none';

    anchorProps.push({
      anchorId: anchor.id,
      category: anchor.category,
      itemId: item.id,
      publicUrl: item.publicUrl,
      ...(item.runtimeCropPart ? { runtimeCropPart: item.runtimeCropPart } : {}),
      ...(item.atlasCell ? { atlasCell: item.atlasCell } : {}),
      logicalX: pos.x,
      logicalY: pos.y,
      fitWidth: anchor.fitWidth,
      fitHeight: anchor.fitHeight,
      scaleAdjust: item.scaleAdjust ?? 1,
      offsetY: item.offsetY ?? 0,
      flipX: Boolean(anchor.flipX),
      shadowKind: item.shadowKind ?? defaultShadow,
      ...(anchor.parentAnchorId ? { parentAnchorId: anchor.parentAnchorId } : {}),
    });
  }

  const surfacesSignature = `${wallMaterialId}|${floorMaterialId}|${counterMaterialId}|${woodThemeId}`;
  const exteriorSignature = `${exterior.publicUrl}|${timeOfDay}`;
  const curtainsSignature = curtains
    .map((c) => `${c.anchorId}:${c.itemId ?? 'none'}:${c.mountStyle}`)
    .join(';');
  const propsSignature = anchorProps
    .map((p) => `${p.anchorId}:${p.itemId}`)
    .join(';');

  return {
    wallMaterialId,
    floorMaterialId,
    counterMaterialId,
    woodThemeId,
    exteriorUrl: exterior.publicUrl,
    timeOfDay,
    curtains,
    anchorProps,
    surfacesSignature,
    exteriorSignature,
    curtainsSignature,
    propsSignature,
  };
}

/**
 * Computes exact CSS positioning & horizontal scroll translation so the Three.js
 * canvas stays pixel-locked to Phaser's fitted 16:9 canvas across desktop,
 * mobile, Decoration Mode shelf-open compression, and Counter <-> Prep camera slides.
 */
export function computeThreeStageViewport(
  phaserCanvasRect: StageBoxRect,
  stageContainerRect: StageBoxRect,
  cameraScrollX: number,
  logicalWidth = LOGICAL_WIDTH,
): ThreeStageViewportLayout {
  const widthPx = Math.max(1, Math.round(phaserCanvasRect.width));
  const heightPx = Math.max(1, Math.round(phaserCanvasRect.height));
  const leftPx = Math.round(phaserCanvasRect.left - stageContainerRect.left);
  const topPx = Math.round(phaserCanvasRect.top - stageContainerRect.top);

  const clampedScrollX = Math.max(0, Math.min(logicalWidth, cameraScrollX));
  const scaleX = widthPx / Math.max(1, logicalWidth);
  const rawTranslate = -Math.round(clampedScrollX * scaleX * 100) / 100;
  const canvasTranslateXPx = rawTranslate === 0 ? 0 : rawTranslate;
  // Once Phaser camera has slid completely into PrepView (scrollX >= 1279),
  // the dining room is off-screen so WebGL rendering can pause completely.
  const visibleInViewport = clampedScrollX < logicalWidth - 1;

  return {
    leftPx,
    topPx,
    widthPx,
    heightPx,
    canvasTranslateXPx,
    visibleInViewport,
  };
}

/**
 * Caps WebGL pixel ratio safely for crisp retina visuals without melting mobile GPUs
 * or stalling software WebGL (SwiftShader) renderers.
 */
export function resolveProductionPixelRatio(
  devicePixelRatio: number,
  isSoftwareGl: boolean,
  stageWidthPx: number,
): number {
  if (isSoftwareGl) return 1;
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const isCompactMobile = stageWidthPx <= 520;
  return Math.min(safeDpr, isCompactMobile ? 1.75 : 2);
}

/**
 * Determines the internal Three.js canvas aspect-locked drawing buffer size.
 */
export function resolveRenderBufferSize(
  cssWidthPx: number,
  cssHeightPx: number,
): { readonly width: number; readonly height: number } {
  const w = Math.max(160, Math.round(cssWidthPx));
  const h = Math.max(90, Math.round(cssHeightPx));
  return { width: w, height: h };
}

/**
 * Pure atomic readiness transition guard so the game never flashes a half-loaded
 * 3D room or the legacy 2D background during initialization.
 */
export function transitionRendererStatus(
  current: ProductionRendererStatus,
  event: 'start_init' | 'init_success' | 'init_fail' | 'context_lost_fatal' | 'dispose',
): ProductionRendererStatus {
  if (current === 'disposed') return 'disposed';
  switch (event) {
    case 'start_init':
      return current === 'uninitialized' ? 'initializing' : current;
    case 'init_success':
      return current === 'initializing' ? 'ready' : current;
    case 'init_fail':
    case 'context_lost_fatal':
      return 'fallback_2d';
    case 'dispose':
      return 'disposed';
  }
}

export function shouldShowReadinessCover(status: ProductionRendererStatus): boolean {
  return status === 'uninitialized' || status === 'initializing';
}

export const PRODUCTION_LOGICAL_ASPECT = LOGICAL_WIDTH / LOGICAL_HEIGHT;
