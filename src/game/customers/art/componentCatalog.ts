import {
  type AccentPaletteId,
  type AccessoryId,
  type AppearanceValidationResult,
  type BodySilhouetteId,
  type BrowStyleId,
  type FacialDetailId,
  type FacialHairId,
  type GlassesId,
  type HairBackId,
  type HairColorId,
  type HairFrontId,
  type HeadShapeId,
  type HeadwearId,
  type ModularAppearanceConfig,
  type ModularAssetEntry,
  type ModularExpressionId,
  type ModularLayerCategory,
  type OutfitId,
  type OutfitPaletteId,
  type PaletteColorTriplet,
  type SkinToneId,
} from './characterArtTypes';
import {
  FACE_FOUNDATION_BY_ID,
  computeFacialStructureKey,
  resolveFacialBlueprint,
} from './faceFoundations';

// ============================================================================
// CURATED COLOR PALETTES (Warm storybook gouache tones matching existing cast)
// ============================================================================

export const SKIN_TONE_PALETTES: Readonly<Record<SkinToneId, PaletteColorTriplet>> = {
  porcelain_warm: {
    base: '#F7D8C4',
    shadow: '#E2B49B',
    highlight: '#FDE8DA',
  },
  peach_cream: {
    base: '#F1C5A3',
    shadow: '#D99E7A',
    highlight: '#FAD8BE',
  },
  golden_wheat: {
    base: '#E7B68A',
    shadow: '#CA8E62',
    highlight: '#F3CB9F',
  },
  warm_tan: {
    base: '#D99E72',
    shadow: '#BA7B52',
    highlight: '#E7B38B',
  },
  honey_amber: {
    base: '#C9895B',
    shadow: '#A7683F',
    highlight: '#D99F73',
  },
  caramel_bronze: {
    base: '#B37349',
    shadow: '#8E5431',
    highlight: '#C6885E',
  },
  rich_chestnut: {
    base: '#955A38',
    shadow: '#733F24',
    highlight: '#AA6E4A',
  },
  deep_espresso: {
    base: '#76432B',
    shadow: '#562D1B',
    highlight: '#8B563C',
  },
};

export const HAIR_COLOR_PALETTES: Readonly<Record<HairColorId, PaletteColorTriplet>> = {
  jet_black: {
    base: '#3C3236',
    shadow: '#2B2125',
    highlight: '#574A50',
  },
  espresso_dark: {
    base: '#4F3733',
    shadow: '#3A2522',
    highlight: '#6A4C46',
  },
  warm_chestnut: {
    base: '#7F4D3B',
    shadow: '#613728',
    highlight: '#9C6550',
  },
  cocoa_brown: {
    base: '#684536',
    shadow: '#4E3125',
    highlight: '#845D4B',
  },
  auburn_copper: {
    base: '#9B4B34',
    shadow: '#783422',
    highlight: '#B9644A',
  },
  honey_blonde: {
    base: '#CE9F5D',
    shadow: '#AC7D3E',
    highlight: '#E2B87A',
  },
  warm_ginger: {
    base: '#BA6B3B',
    shadow: '#954F27',
    highlight: '#D38654',
  },
  soft_silver: {
    base: '#CBC5C0',
    shadow: '#A8A09A',
    highlight: '#E1DCD7',
  },
  salt_pepper: {
    base: '#7B7473',
    shadow: '#5B5555',
    highlight: '#9B9492',
  },
  indigo_ink: {
    base: '#3D3E57',
    shadow: '#2A2B40',
    highlight: '#565878',
  },
};

export const OUTFIT_PALETTES: Readonly<Record<OutfitPaletteId, PaletteColorTriplet>> = {
  sage_cream: {
    base: '#93AB85',
    shadow: '#738C66',
    highlight: '#AEC4A0',
    secondary: '#F5EBD8',
    secondaryShadow: '#DED0B8',
  },
  mustard_ochre: {
    base: '#D39C48',
    shadow: '#B27C2D',
    highlight: '#E4B466',
    secondary: '#F7ECD6',
    secondaryShadow: '#DFCEB0',
  },
  terracotta_rust: {
    base: '#C66A52',
    shadow: '#A14D39',
    highlight: '#DA856D',
    secondary: '#F6E8D4',
    secondaryShadow: '#DFC9AE',
  },
  slate_teal: {
    base: '#6E9A95',
    shadow: '#507A76',
    highlight: '#8AB5B0',
    secondary: '#F5E9CE',
    secondaryShadow: '#DDCBA8',
  },
  berry_plum: {
    base: '#9F5C73',
    shadow: '#7E4157',
    highlight: '#B9788F',
    secondary: '#F7ECE6',
    secondaryShadow: '#DFCED0',
  },
  indigo_denim: {
    base: '#5C7696',
    shadow: '#435A77',
    highlight: '#7892B2',
    secondary: '#F4EBD9',
    secondaryShadow: '#DAD0BC',
  },
  olive_moss: {
    base: '#7F8C58',
    shadow: '#616E3F',
    highlight: '#9AA873',
    secondary: '#F4EAD5',
    secondaryShadow: '#DDD0B6',
  },
  marigold_gold: {
    base: '#DE9F3A',
    shadow: '#BC7E22',
    highlight: '#EEB75A',
    secondary: '#7B463F',
    secondaryShadow: '#5E322C',
  },
  coral_blush: {
    base: '#D98574',
    shadow: '#B86555',
    highlight: '#E99F90',
    secondary: '#FFF3E4',
    secondaryShadow: '#E6D4C0',
  },
  espresso_oat: {
    base: '#87685A',
    shadow: '#684C40',
    highlight: '#A38374',
    secondary: '#EFE0CA',
    secondaryShadow: '#D7C4A8',
  },
  forest_pine: {
    base: '#527B64',
    shadow: '#3B5E4A',
    highlight: '#6D977F',
    secondary: '#F4E9D6',
    secondaryShadow: '#DBD0B8',
  },
  cobalt_sky: {
    base: '#6C8FBC',
    shadow: '#50719E',
    highlight: '#88AAD6',
    secondary: '#F7EFE2',
    secondaryShadow: '#DFD4C4',
  },
  cinnamon_sand: {
    base: '#BC845A',
    shadow: '#9A6640',
    highlight: '#D29C73',
    secondary: '#F7ECD9',
    secondaryShadow: '#DFCFB6',
  },
  lavender_mist: {
    base: '#9486B0',
    shadow: '#746690',
    highlight: '#AEA1C8',
    secondary: '#F8F0E8',
    secondaryShadow: '#E0D6CE',
  },
};

export const ACCENT_PALETTES: Readonly<Record<AccentPaletteId, PaletteColorTriplet>> = {
  marigold: { base: '#DFAA46', shadow: '#BC8629', highlight: '#F1C468' },
  terracotta: { base: '#CA6B52', shadow: '#A54E39', highlight: '#DF876E' },
  teal: { base: '#629892', shadow: '#467873', highlight: '#7FB4AE' },
  berry: { base: '#A65B72', shadow: '#833F54', highlight: '#BF788E' },
  cream: { base: '#EFE2C9', shadow: '#D4C2A2', highlight: '#FBF2E1' },
  espresso: { base: '#765143', shadow: '#583A2F', highlight: '#926B5C' },
  sage: { base: '#8BA67D', shadow: '#6C875E', highlight: '#A6BF98' },
  cobalt: { base: '#5E80AD', shadow: '#44638D', highlight: '#7A9BC7' },
};

export const SKIN_TONE_IDS = Object.keys(SKIN_TONE_PALETTES) as readonly SkinToneId[];
export const HAIR_COLOR_IDS = Object.keys(HAIR_COLOR_PALETTES) as readonly HairColorId[];
export const OUTFIT_PALETTE_IDS = Object.keys(OUTFIT_PALETTES) as readonly OutfitPaletteId[];
export const ACCENT_PALETTE_IDS = Object.keys(ACCENT_PALETTES) as readonly AccentPaletteId[];

// ============================================================================
// COMPONENT ID LISTS
// ============================================================================

export const BODY_SILHOUETTE_IDS: readonly BodySilhouetteId[] = [
  'body_classic',
  'body_broad',
  'body_slender',
  'body_soft',
];

export const HEAD_SHAPE_IDS: readonly HeadShapeId[] = [
  'head_oval',
  'head_round',
  'head_square',
  'head_heart',
  'head_long',
  'head_elder',
];

export const FACIAL_DETAIL_IDS: readonly FacialDetailId[] = [
  'none',
  'detail_freckles',
  'detail_beauty_mark',
  'detail_smile_lines',
  'detail_warm_blush',
];

export const BROW_STYLE_IDS: readonly BrowStyleId[] = [
  'brows_soft',
  'brows_bold',
  'brows_arched',
  'brows_flat',
];

export const EXPRESSION_IDS: readonly ModularExpressionId[] = [
  'neutral',
  'happy',
  'explaining',
  'excited',
  'disappointed',
  'impatient',
  'surprised',
];

export const HAIR_BACK_IDS: readonly HairBackId[] = [
  'none',
  'back_wavy_long',
  'back_straight_long',
  'back_bob_full',
  'back_curly_halo',
  'back_braids_twin',
  'back_low_bun',
  'back_ponytail',
  'back_locs_long',
  'back_hijab_drape',
];

export const HAIR_FRONT_IDS: readonly HairFrontId[] = [
  'hair_wavy_side',
  'hair_bob_curled',
  'hair_curly_afro',
  'hair_short_part',
  'hair_messy_fringe',
  'hair_sleek_bun',
  'hair_braided_crown',
  'hair_locs_framed',
  'hair_buzz_fade',
  'hair_silver_waves',
  'hair_twin_puffs',
  'hair_tousled_curls',
  'hair_hijab_wrap',
  'hair_turban_wrap',
  'hair_swept_quiff',
  'hair_elder_part',
];

export const FACIAL_HAIR_IDS: readonly FacialHairId[] = [
  'none',
  'fh_stubble',
  'fh_neat_beard',
  'fh_full_beard',
  'fh_mustache',
  'fh_goatee',
];

export const OUTFIT_IDS: readonly OutfitId[] = [
  'outfit_kurta_classic',
  'outfit_cardigan_collar',
  'outfit_crew_sweater',
  'outfit_denim_jacket',
  'outfit_zip_hoodie',
  'outfit_blazer_shirt',
  'outfit_linen_buttonup',
  'outfit_shawl_drape',
  'outfit_sweater_vest',
  'outfit_striped_tee',
  'outfit_turtleneck',
  'outfit_studio_apron',
  'outfit_varsity_jacket',
  'outfit_blouse_collar',
];

export const GLASSES_IDS: readonly GlassesId[] = [
  'none',
  'glasses_round_wire',
  'glasses_square_tortoise',
  'glasses_cat_eye',
  'glasses_bold_studio',
  'glasses_half_moon',
];

export const HEADWEAR_IDS: readonly HeadwearId[] = [
  'none',
  'hat_beanie',
  'hat_beret',
  'hat_baseball_cap',
  'hat_sun_hat',
  'hat_headband',
  'hat_newsboy_cap',
];

export const ACCESSORY_IDS: readonly AccessoryId[] = [
  'none',
  'acc_gold_hoops',
  'acc_pearl_studs',
  'acc_knit_scarf',
  'acc_neck_headphones',
  'acc_studio_lanyard',
  'acc_brass_pendant',
  'acc_hair_clip',
];

// ============================================================================
// ASSET MANIFEST FOR MODULAR PNG LAYERS
// ============================================================================

function entry(
  category: ModularLayerCategory,
  id: string,
  label: string,
  recolorMode: ModularAssetEntry['recolorMode'],
): ModularAssetEntry {
  return {
    id,
    category,
    assetKey: `mod_layer_${category}_${id}`,
    path: `/assets/characters/modular/${category}/${id}.png`,
    label,
    recolorMode,
  };
}

export const MODULAR_COMPONENT_ASSETS: readonly ModularAssetEntry[] = [
  // Back hair (9 PNGs; 'none' has no PNG)
  entry('hair_back', 'back_wavy_long', 'Long Wavy Hair (Back)', 'hair'),
  entry('hair_back', 'back_straight_long', 'Long Straight Hair (Back)', 'hair'),
  entry('hair_back', 'back_bob_full', 'Full Bob (Back)', 'hair'),
  entry('hair_back', 'back_curly_halo', 'Curly Halo (Back)', 'hair'),
  entry('hair_back', 'back_braids_twin', 'Twin Braids (Back)', 'hair'),
  entry('hair_back', 'back_low_bun', 'Low Chignon Bun (Back)', 'hair'),
  entry('hair_back', 'back_ponytail', 'High Ponytail (Back)', 'hair'),
  entry('hair_back', 'back_locs_long', 'Long Locs (Back)', 'hair'),
  entry('hair_back', 'back_hijab_drape', 'Hijab Drape (Back)', 'accent'),

  // Body / shoulders + neck (4 PNGs)
  entry('body', 'body_classic', 'Classic Shoulders', 'skin'),
  entry('body', 'body_broad', 'Broad Shoulders', 'skin'),
  entry('body', 'body_slender', 'Slender Shoulders', 'skin'),
  entry('body', 'body_soft', 'Soft Rounded Shoulders', 'skin'),

  // Outfits (14 PNGs)
  entry('outfit', 'outfit_kurta_classic', 'Bengali Embroidered Kurta', 'outfit'),
  entry('outfit', 'outfit_cardigan_collar', 'Knit Cardigan & Collar', 'outfit'),
  entry('outfit', 'outfit_crew_sweater', 'Cozy Ribbed Crew Sweater', 'outfit'),
  entry('outfit', 'outfit_denim_jacket', 'Layered Denim Jacket', 'outfit'),
  entry('outfit', 'outfit_zip_hoodie', 'Street Zip Hoodie', 'outfit'),
  entry('outfit', 'outfit_blazer_shirt', 'Tailored Blazer & Shirt', 'outfit'),
  entry('outfit', 'outfit_linen_buttonup', 'Breezy Linen Button-Up', 'outfit'),
  entry('outfit', 'outfit_shawl_drape', 'Woven Shawl & Dupatta', 'outfit'),
  entry('outfit', 'outfit_sweater_vest', 'Academic Sweater Vest', 'outfit'),
  entry('outfit', 'outfit_striped_tee', 'Striped Everyday Tee', 'outfit'),
  entry('outfit', 'outfit_turtleneck', 'Warm Ribbed Turtleneck', 'outfit'),
  entry('outfit', 'outfit_studio_apron', 'Artisan Canvas Apron', 'outfit'),
  entry('outfit', 'outfit_varsity_jacket', 'Campus Varsity Jacket', 'outfit'),
  entry('outfit', 'outfit_blouse_collar', 'Pleated Collared Blouse', 'outfit'),

  // Head / face shapes + ears (6 PNGs)
  entry('head', 'head_oval', 'Oval Face', 'skin'),
  entry('head', 'head_round', 'Round Face', 'skin'),
  entry('head', 'head_square', 'Square Jaw Face', 'skin'),
  entry('head', 'head_heart', 'Heart Face', 'skin'),
  entry('head', 'head_long', 'Long Oval Face', 'skin'),
  entry('head', 'head_elder', 'Warm Elder Face', 'skin'),

  // Facial details (4 PNGs)
  entry('facial_detail', 'detail_freckles', 'Warm Nose & Cheek Freckles', 'none'),
  entry('facial_detail', 'detail_beauty_mark', 'Subtle Beauty Mark', 'none'),
  entry('facial_detail', 'detail_smile_lines', 'Kind Laugh Lines', 'none'),
  entry('facial_detail', 'detail_warm_blush', 'Rosy Cheek Flush', 'none'),

  // Eyebrows (4 PNGs)
  entry('brows', 'brows_soft', 'Soft Curved Brows', 'hair'),
  entry('brows', 'brows_bold', 'Full Expressive Brows', 'hair'),
  entry('brows', 'brows_arched', 'Arched Brows', 'hair'),
  entry('brows', 'brows_flat', 'Calm Flat Brows', 'hair'),

  // Aligned expressions (7 PNGs)
  entry('expression', 'neutral', 'Warm Neutral', 'none'),
  entry('expression', 'happy', 'Bright Smile', 'none'),
  entry('expression', 'explaining', 'Explaining / Thinking', 'none'),
  entry('expression', 'excited', 'Delighted / Excited', 'none'),
  entry('expression', 'disappointed', 'Let Down / Sad', 'none'),
  entry('expression', 'impatient', 'Impatient / Checking Time', 'none'),
  entry('expression', 'surprised', 'Pleasantly Surprised', 'none'),

  // Facial hair (5 PNGs)
  entry('facial_hair', 'fh_stubble', 'Light Stubble', 'hair'),
  entry('facial_hair', 'fh_neat_beard', 'Neatly Trimmed Beard', 'hair'),
  entry('facial_hair', 'fh_full_beard', 'Warm Full Beard', 'hair'),
  entry('facial_hair', 'fh_mustache', 'Classic Mustache', 'hair'),
  entry('facial_hair', 'fh_goatee', 'Clean Goatee', 'hair'),

  // Front hair (16 PNGs)
  entry('hair_front', 'hair_wavy_side', 'Side-Swept Waves', 'hair'),
  entry('hair_front', 'hair_bob_curled', 'Curled Chin Bob', 'hair'),
  entry('hair_front', 'hair_curly_afro', 'Full Curly Afro', 'hair'),
  entry('hair_front', 'hair_short_part', 'Classic Short Side Part', 'hair'),
  entry('hair_front', 'hair_messy_fringe', 'Playful Messy Fringe', 'hair'),
  entry('hair_front', 'hair_sleek_bun', 'Sleek Top Bun', 'hair'),
  entry('hair_front', 'hair_braided_crown', 'Braided Halo Crown', 'hair'),
  entry('hair_front', 'hair_locs_framed', 'Face-Framing Locs', 'hair'),
  entry('hair_front', 'hair_buzz_fade', 'Clean Buzz Fade', 'hair'),
  entry('hair_front', 'hair_silver_waves', 'Soft Brushed Waves', 'hair'),
  entry('hair_front', 'hair_twin_puffs', 'Coiled Twin Puffs', 'hair'),
  entry('hair_front', 'hair_tousled_curls', 'Tousled Medium Curls', 'hair'),
  entry('hair_front', 'hair_hijab_wrap', 'Draped Hijab Headscarf', 'accent'),
  entry('hair_front', 'hair_turban_wrap', 'Folded Turban Wrap', 'accent'),
  entry('hair_front', 'hair_swept_quiff', 'Swept Studio Quiff', 'hair'),
  entry('hair_front', 'hair_elder_part', 'Gentle Classic Side Part', 'hair'),

  // Glasses (5 PNGs)
  entry('glasses', 'glasses_round_wire', 'Round Brass Wire Frames', 'none'),
  entry('glasses', 'glasses_square_tortoise', 'Tortoiseshell Rectangular', 'none'),
  entry('glasses', 'glasses_cat_eye', 'Vintage Cat-Eye Frames', 'accent'),
  entry('glasses', 'glasses_bold_studio', 'Bold Studio Frames', 'none'),
  entry('glasses', 'glasses_half_moon', 'Reading Half-Moon Glasses', 'none'),

  // Headwear (6 PNGs)
  entry('headwear', 'hat_beanie', 'Ribbed Knit Beanie', 'accent'),
  entry('headwear', 'hat_beret', 'Artist Wool Beret', 'accent'),
  entry('headwear', 'hat_baseball_cap', 'Neighbourhood Cap', 'accent'),
  entry('headwear', 'hat_sun_hat', 'Woven Sun Hat', 'accent'),
  entry('headwear', 'hat_headband', 'Soft Fabric Headband', 'accent'),
  entry('headwear', 'hat_newsboy_cap', 'Tweed Newsboy Cap', 'accent'),

  // Accessories (7 PNGs)
  entry('accessory', 'acc_gold_hoops', 'Gold Hoop Earrings', 'none'),
  entry('accessory', 'acc_pearl_studs', 'Pearl Stud Earrings', 'none'),
  entry('accessory', 'acc_knit_scarf', 'Cozy Knit Scarf', 'accent'),
  entry('accessory', 'acc_neck_headphones', 'Podcast Neck Headphones', 'accent'),
  entry('accessory', 'acc_studio_lanyard', 'Work / Campus Lanyard', 'accent'),
  entry('accessory', 'acc_brass_pendant', 'Warm Brass Pendant', 'none'),
  entry('accessory', 'acc_hair_clip', 'Enamel Hair Clip', 'accent'),
];

const ASSET_BY_CATEGORY_AND_ID = new Map<string, ModularAssetEntry>(
  MODULAR_COMPONENT_ASSETS.map((a) => [`${a.category}:${a.id}`, a]),
);

export function getModularComponentAsset(
  category: ModularLayerCategory,
  id: string,
): ModularAssetEntry | null {
  if (id === 'none') return null;
  return ASSET_BY_CATEGORY_AND_ID.get(`${category}:${id}`) ?? null;
}

// ============================================================================
// STRICT COMPATIBILITY RULES (Zero floating hats, clipped hijabs, or clashing layers)
// ============================================================================

const COVERING_HEAD_STYLES = new Set<HairFrontId>([
  'hair_hijab_wrap',
  'hair_turban_wrap',
]);

const TALL_OR_CROWN_HAIR_STYLES = new Set<HairFrontId>([
  'hair_curly_afro',
  'hair_sleek_bun',
  'hair_braided_crown',
  'hair_twin_puffs',
  'hair_locs_framed',
  'hair_hijab_wrap',
  'hair_turban_wrap',
]);

const HAIR_CLIP_INCOMPATIBLE_STYLES = new Set<HairFrontId>([
  'hair_buzz_fade',
  'hair_hijab_wrap',
  'hair_turban_wrap',
  'hair_short_part',
  'hair_swept_quiff',
  'hair_elder_part',
]);

const EAR_COVERED_HAIR_STYLES = new Set<HairFrontId>(['hair_hijab_wrap']);

/** Recommended valid back-hair pairings for each front hair silhouette. */
export const COMPATIBLE_BACK_HAIR: Readonly<Record<HairFrontId, readonly HairBackId[]>> = {
  hair_wavy_side: ['back_wavy_long', 'back_bob_full', 'back_ponytail', 'back_low_bun'],
  hair_bob_curled: ['back_bob_full', 'back_wavy_long'],
  hair_curly_afro: ['back_curly_halo'],
  hair_short_part: ['none'],
  hair_messy_fringe: ['none', 'back_bob_full', 'back_ponytail'],
  hair_sleek_bun: ['none', 'back_low_bun'],
  hair_braided_crown: ['none', 'back_braids_twin', 'back_low_bun'],
  hair_locs_framed: ['back_locs_long'],
  hair_buzz_fade: ['none'],
  hair_silver_waves: ['back_bob_full', 'back_low_bun', 'none'],
  hair_twin_puffs: ['none'],
  hair_tousled_curls: ['none', 'back_curly_halo', 'back_bob_full'],
  hair_hijab_wrap: ['back_hijab_drape'],
  hair_turban_wrap: ['none'],
  hair_swept_quiff: ['none'],
  hair_elder_part: ['none'],
};

export function validateAppearanceConfig(
  config: ModularAppearanceConfig,
): AppearanceValidationResult {
  const issues: string[] = [];

  if (!BODY_SILHOUETTE_IDS.includes(config.body)) {
    issues.push(`Unknown body silhouette: ${config.body}`);
  }
  if (!HEAD_SHAPE_IDS.includes(config.head)) {
    issues.push(`Unknown head shape: ${config.head}`);
  }
  if (!(config.skinTone in SKIN_TONE_PALETTES)) {
    issues.push(`Unknown skin tone: ${config.skinTone}`);
  }
  if (!HAIR_FRONT_IDS.includes(config.hairFront)) {
    issues.push(`Unknown front hair: ${config.hairFront}`);
  }
  if (!HAIR_BACK_IDS.includes(config.hairBack)) {
    issues.push(`Unknown back hair: ${config.hairBack}`);
  }
  if (!(config.hairColor in HAIR_COLOR_PALETTES)) {
    issues.push(`Unknown hair color: ${config.hairColor}`);
  }
  if (!OUTFIT_IDS.includes(config.outfit)) {
    issues.push(`Unknown outfit: ${config.outfit}`);
  }
  if (!(config.outfitPalette in OUTFIT_PALETTES)) {
    issues.push(`Unknown outfit palette: ${config.outfitPalette}`);
  }

  // Hijab & turban compatibility
  if (config.hairFront === 'hair_hijab_wrap' && config.hairBack !== 'back_hijab_drape') {
    issues.push('hair_hijab_wrap requires back_hijab_drape');
  }
  if (config.hairFront !== 'hair_hijab_wrap' && config.hairBack === 'back_hijab_drape') {
    issues.push('back_hijab_drape can only be used with hair_hijab_wrap');
  }
  if (config.hairFront === 'hair_turban_wrap' && config.hairBack !== 'none') {
    issues.push('hair_turban_wrap requires hairBack = none');
  }
  if (COVERING_HEAD_STYLES.has(config.hairFront) && config.headwear !== 'none') {
    issues.push(`${config.hairFront} cannot stack headwear (${config.headwear})`);
  }
  if (config.hairFront === 'hair_hijab_wrap' && config.facialHair !== 'none') {
    issues.push('hair_hijab_wrap should not pair with facial hair');
  }

  // Tall / sculptural hair cannot wear tight hats
  if (
    TALL_OR_CROWN_HAIR_STYLES.has(config.hairFront) &&
    config.headwear !== 'none' &&
    !(config.headwear === 'hat_headband' && !COVERING_HEAD_STYLES.has(config.hairFront))
  ) {
    issues.push(`${config.headwear} clips with tall/sculpted hair (${config.hairFront})`);
  }

  // Ear & hair-clip placement rules
  if (
    EAR_COVERED_HAIR_STYLES.has(config.hairFront) &&
    (config.accessory === 'acc_gold_hoops' || config.accessory === 'acc_pearl_studs')
  ) {
    issues.push(`Earrings (${config.accessory}) cannot float over hijab wrap`);
  }
  if (
    config.accessory === 'acc_hair_clip' &&
    (HAIR_CLIP_INCOMPATIBLE_STYLES.has(config.hairFront) || config.headwear !== 'none')
  ) {
    issues.push(`Hair clip conflicts with ${config.hairFront} / ${config.headwear}`);
  }

  // Neck accessory clash prevention
  if (
    config.accessory === 'acc_knit_scarf' &&
    (config.outfit === 'outfit_shawl_drape' || config.outfit === 'outfit_turtleneck')
  ) {
    issues.push(`Knit scarf clashes with high-neck outfit (${config.outfit})`);
  }
  if (
    config.accessory === 'acc_neck_headphones' &&
    (config.hairFront === 'hair_hijab_wrap' || config.outfit === 'outfit_shawl_drape')
  ) {
    issues.push('Neck headphones clip with hijab drape or shawl');
  }

  if (
    config.facialBlueprint &&
    !FACE_FOUNDATION_BY_ID.has(config.facialBlueprint.foundationId)
  ) {
    issues.push(`Unknown face foundation: ${config.facialBlueprint.foundationId}`);
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Deterministically repairs any incompatible layer pairing so runtime compositing
 * NEVER produces floating hats, clipping scarves, or detached hair.
 */
export function normalizeAppearanceConfig(
  raw: ModularAppearanceConfig,
): ModularAppearanceConfig {
  let hairBack = raw.hairBack;
  let headwear = raw.headwear;
  let facialHair = raw.facialHair;
  let accessory = raw.accessory;

  if (raw.hairFront === 'hair_hijab_wrap') {
    hairBack = 'back_hijab_drape';
    headwear = 'none';
    facialHair = 'none';
    if (
      accessory === 'acc_gold_hoops' ||
      accessory === 'acc_pearl_studs' ||
      accessory === 'acc_hair_clip' ||
      accessory === 'acc_neck_headphones' ||
      accessory === 'acc_brass_pendant'
    ) {
      accessory = 'none';
    }
  } else if (raw.hairFront === 'hair_turban_wrap') {
    hairBack = 'none';
    headwear = 'none';
    if (accessory === 'acc_hair_clip') {
      accessory = 'none';
    }
  } else {
    if (hairBack === 'back_hijab_drape') {
      hairBack = COMPATIBLE_BACK_HAIR[raw.hairFront]?.[0] ?? 'none';
    }
    const allowedBacks = COMPATIBLE_BACK_HAIR[raw.hairFront];
    if (allowedBacks && !allowedBacks.includes(hairBack)) {
      hairBack = allowedBacks[0] ?? 'none';
    }
  }

  if (
    TALL_OR_CROWN_HAIR_STYLES.has(raw.hairFront) &&
    headwear !== 'none' &&
    !(headwear === 'hat_headband' && !COVERING_HEAD_STYLES.has(raw.hairFront))
  ) {
    headwear = 'none';
  }

  if (
    accessory === 'acc_hair_clip' &&
    (HAIR_CLIP_INCOMPATIBLE_STYLES.has(raw.hairFront) || headwear !== 'none')
  ) {
    accessory = 'none';
  }

  if (
    accessory === 'acc_knit_scarf' &&
    (raw.outfit === 'outfit_shawl_drape' || raw.outfit === 'outfit_turtleneck')
  ) {
    accessory = 'none';
  }

  if (
    accessory === 'acc_neck_headphones' &&
    raw.outfit === 'outfit_shawl_drape'
  ) {
    accessory = 'none';
  }

  const normalizedBase: ModularAppearanceConfig = {
    ...raw,
    hairBack,
    headwear,
    facialHair,
    accessory,
  };
  const resolvedFace = resolveFacialBlueprint(normalizedBase);

  return {
    ...normalizedBase,
    facialBlueprint: resolvedFace,
  };
}

/**
 * Stable deterministic FNV-1a signature of the full appearance config
 * (including structural FacialBlueprint) used for texture cache keys and uniqueness checks.
 */
export function computeAppearanceSignature(
  config: ModularAppearanceConfig,
): string {
  const faceKey = computeFacialStructureKey(resolveFacialBlueprint(config));
  const canonical = [
    config.body,
    config.head,
    faceKey,
    config.skinTone,
    config.facialDetail,
    config.brows,
    config.hairBack,
    config.hairFront,
    config.hairColor,
    config.facialHair,
    config.outfit,
    config.outfitPalette,
    config.glasses,
    config.headwear,
    config.accessory,
    config.accentColor,
  ].join('|');

  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `ap_${hash.toString(36).padStart(7, '0')}`;
}

/**
 * Coarse silhouette + facial structure + palette distinctiveness key ensuring no two residents
 * look like near-identical clones across the 500-person initial population.
 */
export function computeVisualDistinctivenessKey(
  config: ModularAppearanceConfig,
): string {
  const bp = resolveFacialBlueprint(config);
  return [
    bp.foundationId,
    bp.eyeShape,
    bp.noseDesign,
    bp.mouthDesign,
    config.skinTone,
    config.hairFront,
    config.hairBack,
    config.hairColor,
    config.facialHair,
    config.outfit,
    config.outfitPalette,
    config.glasses,
    config.headwear,
    config.accessory,
  ].join('/');
}
