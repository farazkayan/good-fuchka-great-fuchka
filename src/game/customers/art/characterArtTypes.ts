/**
 * Canonical types and constants for the modular layered character-art system
 * powering the Infinite Neighbourhood in Good Fuchka, Great Fuchka.
 *
 * Every modular PNG layer conforms to the exact 450x490 bust-up framing,
 * warm dark plum-brown outline ink (#43252A), and cozy editorial palette
 * established by the original 12 hand-illustrated cast portraits.
 */

export const CANONICAL_PORTRAIT_WIDTH = 450;
export const CANONICAL_PORTRAIT_HEIGHT = 490;

/** Canonical anchor coordinates inside the 450x490 portrait frame. */
export const CANONICAL_PORTRAIT_ANCHORS = {
  centerX: 225,
  eyeY: 204,
  leftEyeX: 188,
  rightEyeX: 262,
  browY: 178,
  noseY: 230,
  mouthY: 258,
  earY: 214,
  leftEarX: 142,
  rightEarX: 308,
  chinY: 298,
  shoulderY: 348,
  bottomCropY: 486,
  originX: 0.5,
  baseScale: 0.78,
} as const;

export const PORTRAIT_INK_HEX = '#43252A';

export type ModularExpressionId =
  | 'neutral'
  | 'happy'
  | 'explaining'
  | 'excited'
  | 'disappointed'
  | 'impatient'
  | 'surprised';

export type ModularLayerCategory =
  | 'hair_back'
  | 'body'
  | 'outfit'
  | 'head'
  | 'facial_detail'
  | 'brows'
  | 'expression'
  | 'facial_hair'
  | 'hair_front'
  | 'glasses'
  | 'headwear'
  | 'accessory';

/** Strict bottom-to-top compositing order for every modular character portrait. */
export const MODULAR_LAYER_ORDER: readonly ModularLayerCategory[] = [
  'hair_back',
  'body',
  'outfit',
  'head',
  'facial_detail',
  'brows',
  'expression',
  'facial_hair',
  'hair_front',
  'glasses',
  'headwear',
  'accessory',
] as const;

export type SkinToneId =
  | 'porcelain_warm'
  | 'peach_cream'
  | 'golden_wheat'
  | 'warm_tan'
  | 'honey_amber'
  | 'caramel_bronze'
  | 'rich_chestnut'
  | 'deep_espresso';

export type HairColorId =
  | 'jet_black'
  | 'espresso_dark'
  | 'warm_chestnut'
  | 'cocoa_brown'
  | 'auburn_copper'
  | 'honey_blonde'
  | 'warm_ginger'
  | 'soft_silver'
  | 'salt_pepper'
  | 'indigo_ink';

export type OutfitPaletteId =
  | 'sage_cream'
  | 'mustard_ochre'
  | 'terracotta_rust'
  | 'slate_teal'
  | 'berry_plum'
  | 'indigo_denim'
  | 'olive_moss'
  | 'marigold_gold'
  | 'coral_blush'
  | 'espresso_oat'
  | 'forest_pine'
  | 'cobalt_sky'
  | 'cinnamon_sand'
  | 'lavender_mist';

export type AccentPaletteId =
  | 'marigold'
  | 'terracotta'
  | 'teal'
  | 'berry'
  | 'cream'
  | 'espresso'
  | 'sage'
  | 'cobalt';

export type BodySilhouetteId =
  | 'body_classic'
  | 'body_broad'
  | 'body_slender'
  | 'body_soft';

export type HeadShapeId =
  | 'head_oval'
  | 'head_round'
  | 'head_square'
  | 'head_heart'
  | 'head_long'
  | 'head_elder';

export type FacialDetailId =
  | 'none'
  | 'detail_freckles'
  | 'detail_beauty_mark'
  | 'detail_smile_lines'
  | 'detail_warm_blush';

export type BrowStyleId =
  | 'brows_soft'
  | 'brows_bold'
  | 'brows_arched'
  | 'brows_flat';

export type HairBackId =
  | 'none'
  | 'back_wavy_long'
  | 'back_straight_long'
  | 'back_bob_full'
  | 'back_curly_halo'
  | 'back_braids_twin'
  | 'back_low_bun'
  | 'back_ponytail'
  | 'back_locs_long'
  | 'back_hijab_drape';

export type HairFrontId =
  | 'hair_wavy_side'
  | 'hair_bob_curled'
  | 'hair_curly_afro'
  | 'hair_short_part'
  | 'hair_messy_fringe'
  | 'hair_sleek_bun'
  | 'hair_braided_crown'
  | 'hair_locs_framed'
  | 'hair_buzz_fade'
  | 'hair_silver_waves'
  | 'hair_twin_puffs'
  | 'hair_tousled_curls'
  | 'hair_hijab_wrap'
  | 'hair_turban_wrap'
  | 'hair_swept_quiff'
  | 'hair_elder_part';

export type FacialHairId =
  | 'none'
  | 'fh_stubble'
  | 'fh_neat_beard'
  | 'fh_full_beard'
  | 'fh_mustache'
  | 'fh_goatee';

export type OutfitId =
  | 'outfit_kurta_classic'
  | 'outfit_cardigan_collar'
  | 'outfit_crew_sweater'
  | 'outfit_denim_jacket'
  | 'outfit_zip_hoodie'
  | 'outfit_blazer_shirt'
  | 'outfit_linen_buttonup'
  | 'outfit_shawl_drape'
  | 'outfit_sweater_vest'
  | 'outfit_striped_tee'
  | 'outfit_turtleneck'
  | 'outfit_studio_apron'
  | 'outfit_varsity_jacket'
  | 'outfit_blouse_collar';

export type GlassesId =
  | 'none'
  | 'glasses_round_wire'
  | 'glasses_square_tortoise'
  | 'glasses_cat_eye'
  | 'glasses_bold_studio'
  | 'glasses_half_moon';

export type HeadwearId =
  | 'none'
  | 'hat_beanie'
  | 'hat_beret'
  | 'hat_baseball_cap'
  | 'hat_sun_hat'
  | 'hat_headband'
  | 'hat_newsboy_cap';

export type AccessoryId =
  | 'none'
  | 'acc_gold_hoops'
  | 'acc_pearl_studs'
  | 'acc_knit_scarf'
  | 'acc_neck_headphones'
  | 'acc_studio_lanyard'
  | 'acc_brass_pendant'
  | 'acc_hair_clip';

export type FaceFoundationId = `ff_${string}`;

export type JawContourId =
  | 'oval_balanced'
  | 'round_soft'
  | 'square_strong'
  | 'angular_chiseled'
  | 'tapered_heart'
  | 'long_slender'
  | 'broad_heavy'
  | 'diamond_pointed'
  | 'pear_full'
  | 'sculpted_mature';

export type CheekStructureId =
  | 'soft_rounded'
  | 'high_sculpted'
  | 'lean_flat'
  | 'full_apple'
  | 'broad_warm'
  | 'hollow_mature';

export type EyeShapeId =
  | 'almond_classic'
  | 'wide_round'
  | 'narrow_hooded'
  | 'upturned_bright'
  | 'downturned_gentle'
  | 'deep_set_focused'
  | 'monolid_sleek'
  | 'heavy_lid_relaxed'
  | 'compact_warm'
  | 'wide_oval_open'
  | 'angular_sharp'
  | 'mature_kind';

export type EyeSpacingId = 'close' | 'balanced' | 'wide';
export type EyeScaleId = 'compact' | 'medium' | 'large';

export type AnatomicalBrowId =
  | 'soft_curved'
  | 'thick_straight'
  | 'high_arched'
  | 'bushy_expressive'
  | 'thin_tapered'
  | 'sharp_angled'
  | 'short_compact'
  | 'long_sweeping'
  | 'low_heavy'
  | 'soft_mature';

export type NoseDesignId =
  | 'button_petite'
  | 'straight_slender'
  | 'broad_soft'
  | 'aquiline_sculpted'
  | 'rounded_bulb'
  | 'long_narrow'
  | 'upturned_retro'
  | 'wide_flat_bridge'
  | 'prominent_angular'
  | 'classic_teardrop'
  | 'hooked_character'
  | 'compact_nub';

export type MouthDesignId =
  | 'neutral_relaxed'
  | 'full_cupid_bow'
  | 'wide_warm_rest'
  | 'narrow_neat_bow'
  | 'thin_composed'
  | 'soft_downturn_rest'
  | 'asym_wry_rest'
  | 'plump_lower_lip'
  | 'broad_defined_lips'
  | 'gentle_closed_smile'
  | 'pursed_thoughtful'
  | 'soft_mature_line';

export type EarStyleId =
  | 'classic_medium'
  | 'small_tucked'
  | 'rounded_prominent'
  | 'long_lobed'
  | 'angled_neat';

export type AgePresentationId =
  | 'young_adult'
  | 'adult'
  | 'mature'
  | 'older_adult';

export type DistinguishingMarkId =
  | 'none'
  | 'freckles_bridge'
  | 'freckles_full'
  | 'mole_cheek_l'
  | 'mole_cheek_r'
  | 'mole_lip'
  | 'dimples'
  | 'chin_cleft'
  | 'brow_notch'
  | 'under_eye_charm';

export type FaceAsymmetryPresetId =
  | 'balanced_organic'
  | 'left_brow_poise'
  | 'right_brow_curious'
  | 'warm_left_smirk'
  | 'warm_right_smirk'
  | 'gentle_head_tilt_feel';

/**
 * Structural facial identity blueprint independent of hairstyle, clothing,
 * accessories, expression, or skin-tone palette.
 */
export interface FacialBlueprint {
  /** Permanent finished face design identifier (e.g. face_001..face_536+ or legacy derived). */
  readonly faceDesignId?: string;
  readonly foundationId: FaceFoundationId;
  readonly jawContour: JawContourId;
  readonly cheekStructure: CheekStructureId;
  readonly eyeShape: EyeShapeId;
  readonly eyeSpacing: EyeSpacingId;
  readonly eyeScale: EyeScaleId;
  readonly browDesign: AnatomicalBrowId;
  readonly noseDesign: NoseDesignId;
  readonly mouthDesign: MouthDesignId;
  readonly earStyle: EarStyleId;
  readonly agePresentation: AgePresentationId;
  readonly distinguishingMark: DistinguishingMarkId;
  /** Subtle intentional hand-illustrated asymmetry (never grotesque distortion). */
  readonly asymmetryPreset?: FaceAsymmetryPresetId;
}

/**
 * Compact, deterministic appearance recipe for any modular signature or procedural customer.
 * Serializes cleanly for persistence and hashes to a unique texture-cache key.
 */
export interface ModularAppearanceConfig {
  readonly body: BodySilhouetteId;
  readonly head: HeadShapeId;
  readonly skinTone: SkinToneId;
  readonly facialDetail: FacialDetailId;
  readonly brows: BrowStyleId;
  readonly hairBack: HairBackId;
  readonly hairFront: HairFrontId;
  readonly hairColor: HairColorId;
  readonly facialHair: FacialHairId;
  readonly outfit: OutfitId;
  readonly outfitPalette: OutfitPaletteId;
  readonly glasses: GlassesId;
  readonly headwear: HeadwearId;
  readonly accessory: AccessoryId;
  readonly accentColor: AccentPaletteId;
  /**
   * Task 016.6 anatomical facial identity blueprint.
   * Optional on legacy configs so saved or legacy recipes deterministically resolve one.
   */
  readonly facialBlueprint?: FacialBlueprint;
}

export interface PaletteColorTriplet {
  readonly base: string;
  readonly shadow: string;
  readonly highlight: string;
  readonly secondary?: string;
  readonly secondaryShadow?: string;
}

export interface ModularAssetEntry {
  readonly id: string;
  readonly category: ModularLayerCategory;
  readonly assetKey: string;
  readonly path: string;
  readonly label: string;
  readonly recolorMode: 'none' | 'skin' | 'hair' | 'outfit' | 'accent';
}

export interface AppearanceValidationResult {
  readonly valid: boolean;
  readonly issues: readonly string[];
}
