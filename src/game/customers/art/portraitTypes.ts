import type { GameSeason } from '../../day/seasonCalendar';

/**
 * Canonical display geometry reference derived from the approved Screenshot 3 presentation.
 * Portraits scale dynamically by `TARGET_COUNTER_DISPLAY_HEIGHT / actualTextureHeight`
 * regardless of native asset resolution (960px, ~749px, or ~190px) so every character
 * renders at the exact same consistent physical size behind the counter.
 */
export const CANONICAL_PORTRAIT_REFERENCE_HEIGHT = 490;
export const TARGET_COUNTER_DISPLAY_HEIGHT = 316;
export const COUNTER_CUSTOMER_ANCHOR_X = 272;
/**
 * Counter slab opaque top edge sits at y = 492 in 1280x720 logical coordinates.
 * Anchoring the bottom of our full upper-body portrait at y = 508 tucks only ~16px
 * cleanly behind the counter lip so shoulders, collars, scarves, and outfits remain
 * fully visible above the counter (matching approved Screenshot 3).
 */
export const COUNTER_CUSTOMER_ANCHOR_Y = 508;

/** Neutral non-character placeholder texture key used while an async WebP portrait loads. */
export const NEUTRAL_PORTRAIT_PLACEHOLDER_KEY = '__canonical_portrait_placeholder__';

/**
 * Legacy-compatible expression IDs plus canonical 28-panel sheet expressions.
 */
export type ModularExpressionId =
  | 'neutral'
  | 'happy'
  | 'explaining'
  | 'excited'
  | 'disappointed'
  | 'impatient'
  | 'surprised';

/**
 * Canonical 7 expressions present in every 28-panel character master sheet (columns 0..6).
 */
export type SheetPortraitExpression =
  | 'neutral'
  | 'happy'
  | 'confused'
  | 'disappointed'
  | 'impatient'
  | 'surprised'
  | 'delighted';

export const SHEET_PORTRAIT_EXPRESSIONS: readonly SheetPortraitExpression[] = [
  'neutral',
  'happy',
  'confused',
  'disappointed',
  'impatient',
  'surprised',
  'delighted',
] as const;

export type UnifiedCustomerExpression =
  | ModularExpressionId
  | SheetPortraitExpression;

export function toSheetPortraitExpression(
  expression: UnifiedCustomerExpression,
): SheetPortraitExpression {
  switch (expression) {
    case 'neutral':
      return 'neutral';
    case 'happy':
      return 'happy';
    case 'confused':
    case 'explaining':
      return 'confused';
    case 'disappointed':
      return 'disappointed';
    case 'impatient':
      return 'impatient';
    case 'surprised':
      return 'surprised';
    case 'delighted':
    case 'excited':
      return 'delighted';
    default:
      return 'neutral';
  }
}

export function toModularExpressionId(
  expression: UnifiedCustomerExpression,
): ModularExpressionId {
  switch (expression) {
    case 'confused':
      return 'explaining';
    case 'delighted':
      return 'excited';
    case 'neutral':
    case 'happy':
    case 'explaining':
    case 'excited':
    case 'disappointed':
    case 'impatient':
    case 'surprised':
      return expression;
    default:
      return 'neutral';
  }
}

export interface PortraitManifestCharacterEntry {
  readonly faceId: string;
  readonly faceNumber: number;
  readonly canonicalTitle: string;
  readonly sourceTier: 'existing_master28' | 'supplied_4k_10k' | 'supplied_4k_5k' | string;
  readonly sourceFile: string;
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly width: number;
  readonly height: number;
}

export interface CharacterPortraitManifest {
  readonly schemaVersion: number;
  readonly maxPortraitDim: number;
  readonly format: 'webp';
  readonly webpQuality: number;
  readonly webpAlphaQuality: number;
  readonly baseUrl: string;
  readonly seasons: readonly GameSeason[];
  readonly expressions: readonly SheetPortraitExpression[];
  readonly characters: readonly PortraitManifestCharacterEntry[];
  readonly quarantinedFaceIds: readonly string[];
  readonly missingFaceIds: readonly string[];
}

export function getPortraitTextureKey(
  faceId: string,
  season: GameSeason,
  expression: UnifiedCustomerExpression,
): string {
  const sheetExpr = toSheetPortraitExpression(expression);
  return `face_portrait_${faceId}_${season}_${sheetExpr}`;
}

export function getPortraitAssetUrl(
  baseUrl: string,
  faceId: string,
  season: GameSeason,
  expression: UnifiedCustomerExpression,
): string {
  const sheetExpr = toSheetPortraitExpression(expression);
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/${faceId}/${season}/${sheetExpr}.webp`;
}
