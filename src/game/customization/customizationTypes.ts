/**
 * Core data types for Task 017 — Complete Restaurant Customisation System (v2 Overhaul).
 * Keeps persisted ownership, saved room layout, layout presets, unsaved draft,
 * temporary live previews, multi-instance furniture, and linked window groups
 * cleanly modeled and strictly separated.
 */

export type CustomizationSurfaceType = 'wall' | 'floor' | 'counter';

export type CustomizationCategoryId =
  | 'walls'
  | 'flooring'
  | 'counter'
  | 'tables'
  | 'chairs'
  | 'benches'
  | 'ceiling_lights'
  | 'wall_lights'
  | 'plants'
  | 'floor_decor'
  | 'wall_decor'
  | 'tabletop_decor'
  | 'windows'
  | 'seasonal';

export type AnchorCategoryId = Exclude<
  CustomizationCategoryId,
  'walls' | 'flooring' | 'counter'
>;

export type WindowTreatmentApplyMode = 'linked_all' | 'per_window';

export type WindowMountStyle = 'full_drapes' | 'cafe_half' | 'roman_blind';

export type ShadowFootprintKind =
  | 'table_round'
  | 'table_square'
  | 'chair'
  | 'bench'
  | 'plant'
  | 'none';

export type RuntimeCropPart = 'bistro_table' | 'bistro_chair';

export type CustomizationTarget =
  | { readonly kind: 'surface'; readonly surface: CustomizationSurfaceType }
  | { readonly kind: 'anchor'; readonly anchorId: string }
  | { readonly kind: 'window_group' };

export interface AtlasCellCrop {
  readonly atlasId: string;
  readonly atlasUrl: string;
  readonly row: number;
  readonly col: number;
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
  readonly borderTouchPixels: number;
  /** Safe extra top pixels (<= 4px) so top-border hanging cords are never clipped. */
  readonly safeTopPadPx: number;
}

export interface CustomizationItemDef {
  readonly id: string;
  readonly manifestAssetId: string;
  readonly displayName: string;
  readonly shortDescription: string;
  readonly category: CustomizationCategoryId;
  readonly surfaceType?: CustomizationSurfaceType;
  readonly compatibleCategories: readonly AnchorCategoryId[];
  readonly isDefault: boolean;
  readonly isCompoundSet?: boolean;
  /** Non-destructive runtime component extraction for multi-object source sprites. */
  readonly runtimeCropPart?: RuntimeCropPart;
  /** Fitting rule for window treatment artwork inside Maple Row window bays. */
  readonly windowMountStyle?: WindowMountStyle;
  /** Grounded floor contact shadow footprint style. */
  readonly shadowKind?: ShadowFootprintKind;
  readonly price: number;
  readonly publicUrl: string;
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly atlasCell?: AtlasCellCrop;
  /** Optional display scaling tweak relative to the anchor's base fit size. */
  readonly scaleAdjust?: number;
  /** Optional vertical nudge (in 1280x720 logical px) to ground visual feet/rims naturally. */
  readonly offsetY?: number;
}

export interface StructuralAssetDef {
  readonly id: string;
  readonly publicUrl: string;
  readonly width: number;
  readonly height: number;
  readonly role: 'interior_shell' | 'window_glass_sheen';
}

export interface CategoryMeta {
  readonly id: CustomizationCategoryId;
  readonly label: string;
  readonly shortLabel: string;
  readonly isSurface: boolean;
  readonly surfaceType?: CustomizationSurfaceType;
  readonly description: string;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface SurfaceRegionDef {
  readonly surface: CustomizationSurfaceType;
  readonly category: CustomizationCategoryId;
  readonly label: string;
  readonly polygons: readonly (readonly Point2D[])[];
  readonly focusPoint: Point2D;
}

export interface AnchorDef {
  readonly id: string;
  readonly label: string;
  readonly shortLabel?: string;
  readonly category: AnchorCategoryId;
  readonly allowedCategories: readonly AnchorCategoryId[];
  /** Logical 1280x720 scene coordinates derived from the 2720x1530 shell geometry. */
  readonly x: number;
  readonly y: number;
  readonly originX: number;
  readonly originY: number;
  /** Target fit bounding box in logical 1280x720 pixels (aspect ratio preserved). */
  readonly fitWidth: number;
  readonly fitHeight: number;
  /** Explicit hit-test box centered around (x, y) offset by hitOffsetY. */
  readonly hitWidth: number;
  readonly hitHeight: number;
  readonly hitOffsetY: number;
  readonly rotationDeg: number;
  readonly depth: number;
  readonly flipX?: boolean;
  /** Optional logical group ID (e.g. 'dining_group_left', 'window_bays'). */
  readonly groupId?: string;
  readonly parentAnchorId?: string;
  /** Offset relative to parent anchor (x, y) when parentAnchorId is set. */
  readonly parentOffsetX?: number;
  readonly parentOffsetY?: number;
  /** If true, this anchor is hidden when its parent table uses a compound 3-piece bistro set. */
  readonly hiddenByParentCompoundSet?: boolean;
  /** Clearance note verifying this anchor stays outside doorway / customer / handoff zones. */
  readonly clearanceZone: string;
  /** Optional default item ID equipped on a brand-new restaurant. */
  readonly defaultItemId: string | null;
}

export interface RestaurantSurfacesState {
  readonly wall: string;
  readonly floor: string;
  readonly counter: string;
}

export interface WindowGroupLayoutState {
  readonly mode: WindowTreatmentApplyMode;
  readonly linkedItemId: string | null;
}

export interface PlacedAnchorInstance {
  readonly instanceId: string;
  readonly anchorId: string;
  readonly itemId: string;
  readonly groupId?: string;
}

export interface RestaurantLayoutData {
  readonly surfaces: RestaurantSurfacesState;
  readonly anchors: Readonly<Record<string, string | null>>;
  readonly windowGroup: WindowGroupLayoutState;
  readonly instances?: readonly PlacedAnchorInstance[];
}

export interface LayoutPresetSlot {
  readonly slotIndex: 0 | 1 | 2;
  readonly name: string;
  readonly layout: RestaurantLayoutData | null;
  readonly updatedAtIso: string | null;
}

export interface RestaurantCustomizationState {
  readonly schemaVersion: number;
  readonly ownedItemIds: readonly string[];
  readonly savedLayout: RestaurantLayoutData;
  readonly presets: readonly [LayoutPresetSlot, LayoutPresetSlot, LayoutPresetSlot];
  readonly activePresetSlot: 0 | 1 | 2 | null;
}

export interface CustomizationPreviewState {
  readonly target: CustomizationTarget;
  readonly itemId: string;
}

export interface CustomizationDraftState {
  readonly layout: RestaurantLayoutData;
  readonly preview: CustomizationPreviewState | null;
  readonly activePresetSlot: 0 | 1 | 2 | null;
}

export type ItemPresentationStatus =
  | 'previewing'
  | 'equipped'
  | 'owned'
  | 'default'
  | 'unowned';

export interface CustomizationPurchaseResult {
  readonly ok: boolean;
  readonly reason?:
    | 'unknown_item'
    | 'already_owned'
    | 'insufficient_funds'
    | 'incompatible_target';
  readonly money: number;
  readonly spent: number;
  readonly customization: RestaurantCustomizationState;
  readonly draft: CustomizationDraftState;
  readonly message: string;
}

export interface PresetApplyResult {
  readonly ok: boolean;
  readonly draft: CustomizationDraftState;
  readonly fallbackCount: number;
  readonly message: string;
}
