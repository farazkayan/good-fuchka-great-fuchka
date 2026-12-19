import type {
  AgePresentationId,
  AnatomicalBrowId,
  CheekStructureId,
  DistinguishingMarkId,
  EarStyleId,
  EyeScaleId,
  EyeShapeId,
  EyeSpacingId,
  FaceAsymmetryPresetId,
  FaceFoundationId,
  FacialBlueprint,
  HeadShapeId,
  JawContourId,
  ModularAppearanceConfig,
  MouthDesignId,
  NoseDesignId,
} from './characterArtTypes';
import { EXTENDED_36_FOUNDATION_SEEDS } from './faceFoundationsExtended';

export type FaceFamilyId =
  | 'oval_balanced'
  | 'broad_square'
  | 'round_soft'
  | 'long_slender'
  | 'heart_diamond'
  | 'pear_strong_lower'
  | 'mature_sculpted';

/**
 * Geometric anatomical metrics for a curated face foundation inside the canonical
 * 450x490 portrait frame (centerX = 225). Every metric stays inside the safe hair,
 * hijab, hat, neck, and glasses compatibility envelope while producing genuinely
 * distinct cranial, cheekbone, jaw, chin, ear, and mid-face silhouettes.
 */
export interface FaceFoundationGeometry {
  readonly crownY: number;           // 100..112
  readonly foreheadHalfW: number;    // 61..76
  readonly templeHalfW: number;      // 66..78 (safe inside hair/hijab temples)
  readonly cheekHalfW: number;       // 65..88
  readonly cheekY: number;           // 214..238
  readonly jawHalfW: number;         // 45..82
  readonly jawY: number;             // 252..276
  readonly chinHalfW: number;        // 14..52
  readonly chinY: number;            // 285..308
  readonly jawCornerSharpness: number; // 0.0 (very round) .. 1.0 (crisp angular)
  readonly chinFlatness: number;       // 0.0 (pointed/rounded) .. 1.0 (flat square)
  readonly eyeYOffset: number;       // -5..+5 relative to canonical eyeY=204
  readonly browGapOffset: number;    // -4..+4 relative to default brow-eye gap
  readonly noseLengthScale: number;  // 0.80..1.25
  readonly noseWidthScale: number;   // 0.80..1.28
  readonly mouthYOffset: number;     // -5..+6 relative to canonical mouthY=259
  readonly mouthWidthScale: number;  // 0.82..1.22
}

export interface FaceFoundationSpec {
  readonly id: FaceFoundationId;
  readonly label: string;
  readonly family: FaceFamilyId;
  readonly legacyHeadShape: HeadShapeId;
  readonly geometry: FaceFoundationGeometry;
  readonly defaultBlueprint: Omit<FacialBlueprint, 'foundationId'>;
  readonly compatibleEyes: readonly EyeShapeId[];
  readonly compatibleBrows: readonly AnatomicalBrowId[];
  readonly compatibleNoses: readonly NoseDesignId[];
  readonly compatibleMouths: readonly MouthDesignId[];
  readonly compatibleEars: readonly EarStyleId[];
  readonly compatibleCheeks: readonly CheekStructureId[];
  readonly compatibleAges: readonly AgePresentationId[];
}

export const JAW_CONTOUR_IDS: readonly JawContourId[] = [
  'oval_balanced',
  'round_soft',
  'square_strong',
  'angular_chiseled',
  'tapered_heart',
  'long_slender',
  'broad_heavy',
  'diamond_pointed',
  'pear_full',
  'sculpted_mature',
];

export const CHEEK_STRUCTURE_IDS: readonly CheekStructureId[] = [
  'soft_rounded',
  'high_sculpted',
  'lean_flat',
  'full_apple',
  'broad_warm',
  'hollow_mature',
];

export const EYE_SHAPE_IDS: readonly EyeShapeId[] = [
  'almond_classic',
  'wide_round',
  'narrow_hooded',
  'upturned_bright',
  'downturned_gentle',
  'deep_set_focused',
  'monolid_sleek',
  'heavy_lid_relaxed',
  'compact_warm',
  'wide_oval_open',
  'angular_sharp',
  'mature_kind',
];

export const EYE_SPACING_IDS: readonly EyeSpacingId[] = ['close', 'balanced', 'wide'];
export const EYE_SCALE_IDS: readonly EyeScaleId[] = ['compact', 'medium', 'large'];

export const ANATOMICAL_BROW_IDS: readonly AnatomicalBrowId[] = [
  'soft_curved',
  'thick_straight',
  'high_arched',
  'bushy_expressive',
  'thin_tapered',
  'sharp_angled',
  'short_compact',
  'long_sweeping',
  'low_heavy',
  'soft_mature',
];

export const NOSE_DESIGN_IDS: readonly NoseDesignId[] = [
  'button_petite',
  'straight_slender',
  'broad_soft',
  'aquiline_sculpted',
  'rounded_bulb',
  'long_narrow',
  'upturned_retro',
  'wide_flat_bridge',
  'prominent_angular',
  'classic_teardrop',
  'hooked_character',
  'compact_nub',
];

export const MOUTH_DESIGN_IDS: readonly MouthDesignId[] = [
  'neutral_relaxed',
  'full_cupid_bow',
  'wide_warm_rest',
  'narrow_neat_bow',
  'thin_composed',
  'soft_downturn_rest',
  'asym_wry_rest',
  'plump_lower_lip',
  'broad_defined_lips',
  'gentle_closed_smile',
  'pursed_thoughtful',
  'soft_mature_line',
];

export const EAR_STYLE_IDS: readonly EarStyleId[] = [
  'classic_medium',
  'small_tucked',
  'rounded_prominent',
  'long_lobed',
  'angled_neat',
];

export const AGE_PRESENTATION_IDS: readonly AgePresentationId[] = [
  'young_adult',
  'adult',
  'mature',
  'older_adult',
];

export const DISTINGUISHING_MARK_IDS: readonly DistinguishingMarkId[] = [
  'none',
  'freckles_bridge',
  'freckles_full',
  'mole_cheek_l',
  'mole_cheek_r',
  'mole_lip',
  'dimples',
  'chin_cleft',
  'brow_notch',
  'under_eye_charm',
];

export const ASYMMETRY_PRESET_IDS: readonly FaceAsymmetryPresetId[] = [
  'balanced_organic',
  'left_brow_poise',
  'right_brow_curious',
  'warm_left_smirk',
  'warm_right_smirk',
  'gentle_head_tilt_feel',
];

// ============================================================================
// 120 CURATED FACE FOUNDATIONS (7 ANATOMICAL FAMILIES + 36 EXTENDED ARCHETYPES)
// ============================================================================

interface FoundationSeedTuple {
  readonly id: FaceFoundationId;
  readonly label: string;
  readonly family: FaceFamilyId;
  readonly legacyHeadShape: HeadShapeId;
  readonly geom: FaceFoundationGeometry;
  readonly jaw: JawContourId;
  readonly cheek: CheekStructureId;
  readonly eye: EyeShapeId;
  readonly eyeSpacing: EyeSpacingId;
  readonly eyeScale: EyeScaleId;
  readonly brow: AnatomicalBrowId;
  readonly nose: NoseDesignId;
  readonly mouth: MouthDesignId;
  readonly ear: EarStyleId;
  readonly age: AgePresentationId;
  readonly mark: DistinguishingMarkId;
}

/**
 * Enforces warm, natural human storybook proportions inspired by the original 12 cast:
 * eliminates pinched triangular spear-chins, extreme cheekbone overhang, and tiny
 * underdeveloped nose/mouth scales while preserving distinct anatomical silhouettes.
 */
function harmonizeGeometry(g: FaceFoundationGeometry): FaceFoundationGeometry {
  const cheekHalfW = Math.max(68, Math.min(84, g.cheekHalfW));
  const templeHalfW = Math.max(Math.min(78, Math.max(g.templeHalfW, cheekHalfW - 5)), 67);
  const foreheadHalfW = Math.max(Math.min(76, Math.max(g.foreheadHalfW, cheekHalfW - 8)), 65);
  const jawHalfW = Math.max(Math.max(56, cheekHalfW - 15), Math.min(78, g.jawHalfW));
  const chinHalfW = Math.max(
    25,
    Math.min(46, Math.max(g.chinHalfW, Math.round(jawHalfW * 0.44))),
  );
  const chinY = Math.max(289, Math.min(305, g.chinY));
  const eyeYOffset = Math.max(-3, Math.min(3, g.eyeYOffset));
  const mouthYOffset = Math.max(-3, Math.min(4, g.mouthYOffset));
  const noseLengthScale = Math.max(0.9, Math.min(1.18, g.noseLengthScale));
  const noseWidthScale = Math.max(0.92, Math.min(1.24, g.noseWidthScale));
  const mouthWidthScale = Math.max(0.94, Math.min(1.18, g.mouthWidthScale));

  return {
    ...g,
    foreheadHalfW,
    templeHalfW,
    cheekHalfW,
    jawHalfW,
    chinHalfW,
    chinY,
    eyeYOffset,
    mouthYOffset,
    noseLengthScale,
    noseWidthScale,
    mouthWidthScale,
  };
}

function buildSpec(s: FoundationSeedTuple, index: number): FaceFoundationSpec {
  // Family-appropriate curated variation pools so every resident built on a foundation
  // remains anatomically coherent while offering huge genuine structural diversity.
  const eyePools: Record<FaceFamilyId, readonly EyeShapeId[]> = {
    oval_balanced: ['almond_classic', 'wide_oval_open', 'upturned_bright', 'downturned_gentle', 'monolid_sleek', 'compact_warm'],
    broad_square: ['narrow_hooded', 'deep_set_focused', 'angular_sharp', 'heavy_lid_relaxed', 'almond_classic', 'compact_warm'],
    round_soft: ['wide_round', 'compact_warm', 'downturned_gentle', 'wide_oval_open', 'almond_classic', 'monolid_sleek'],
    long_slender: ['almond_classic', 'narrow_hooded', 'angular_sharp', 'monolid_sleek', 'deep_set_focused', 'heavy_lid_relaxed'],
    heart_diamond: ['upturned_bright', 'wide_oval_open', 'almond_classic', 'wide_round', 'angular_sharp', 'monolid_sleek'],
    pear_strong_lower: ['heavy_lid_relaxed', 'downturned_gentle', 'compact_warm', 'deep_set_focused', 'wide_round', 'narrow_hooded'],
    mature_sculpted: ['mature_kind', 'deep_set_focused', 'heavy_lid_relaxed', 'downturned_gentle', 'narrow_hooded', 'almond_classic'],
  };

  const browPools: Record<FaceFamilyId, readonly AnatomicalBrowId[]> = {
    oval_balanced: ['soft_curved', 'high_arched', 'long_sweeping', 'thick_straight', 'thin_tapered'],
    broad_square: ['thick_straight', 'bushy_expressive', 'low_heavy', 'sharp_angled', 'short_compact'],
    round_soft: ['soft_curved', 'short_compact', 'high_arched', 'thick_straight', 'long_sweeping'],
    long_slender: ['thin_tapered', 'sharp_angled', 'long_sweeping', 'soft_curved', 'high_arched'],
    heart_diamond: ['high_arched', 'thin_tapered', 'sharp_angled', 'soft_curved', 'long_sweeping'],
    pear_strong_lower: ['bushy_expressive', 'low_heavy', 'soft_curved', 'thick_straight', 'short_compact'],
    mature_sculpted: ['soft_mature', 'bushy_expressive', 'low_heavy', 'thin_tapered', 'long_sweeping'],
  };

  const nosePools: Record<FaceFamilyId, readonly NoseDesignId[]> = {
    oval_balanced: ['straight_slender', 'classic_teardrop', 'button_petite', 'broad_soft', 'aquiline_sculpted', 'rounded_bulb'],
    broad_square: ['broad_soft', 'prominent_angular', 'wide_flat_bridge', 'rounded_bulb', 'hooked_character', 'aquiline_sculpted'],
    round_soft: ['button_petite', 'rounded_bulb', 'compact_nub', 'broad_soft', 'upturned_retro', 'classic_teardrop'],
    long_slender: ['long_narrow', 'straight_slender', 'aquiline_sculpted', 'hooked_character', 'prominent_angular', 'classic_teardrop'],
    heart_diamond: ['upturned_retro', 'button_petite', 'straight_slender', 'classic_teardrop', 'long_narrow', 'compact_nub'],
    pear_strong_lower: ['rounded_bulb', 'wide_flat_bridge', 'broad_soft', 'compact_nub', 'hooked_character', 'prominent_angular'],
    mature_sculpted: ['aquiline_sculpted', 'hooked_character', 'long_narrow', 'broad_soft', 'prominent_angular', 'rounded_bulb'],
  };

  const mouthPools: Record<FaceFamilyId, readonly MouthDesignId[]> = {
    oval_balanced: ['neutral_relaxed', 'full_cupid_bow', 'wide_warm_rest', 'gentle_closed_smile', 'plump_lower_lip', 'asym_wry_rest'],
    broad_square: ['broad_defined_lips', 'thin_composed', 'neutral_relaxed', 'soft_downturn_rest', 'asym_wry_rest', 'wide_warm_rest'],
    round_soft: ['full_cupid_bow', 'plump_lower_lip', 'gentle_closed_smile', 'narrow_neat_bow', 'wide_warm_rest', 'neutral_relaxed'],
    long_slender: ['thin_composed', 'narrow_neat_bow', 'pursed_thoughtful', 'neutral_relaxed', 'soft_downturn_rest', 'full_cupid_bow'],
    heart_diamond: ['narrow_neat_bow', 'full_cupid_bow', 'asym_wry_rest', 'plump_lower_lip', 'gentle_closed_smile', 'pursed_thoughtful'],
    pear_strong_lower: ['wide_warm_rest', 'broad_defined_lips', 'soft_downturn_rest', 'neutral_relaxed', 'plump_lower_lip', 'soft_mature_line'],
    mature_sculpted: ['soft_mature_line', 'thin_composed', 'soft_downturn_rest', 'neutral_relaxed', 'gentle_closed_smile', 'broad_defined_lips'],
  };

  const cheekPools: Record<FaceFamilyId, readonly CheekStructureId[]> = {
    oval_balanced: ['soft_rounded', 'high_sculpted', 'lean_flat', 'broad_warm'],
    broad_square: ['broad_warm', 'high_sculpted', 'lean_flat'],
    round_soft: ['full_apple', 'soft_rounded', 'broad_warm'],
    long_slender: ['lean_flat', 'high_sculpted', 'hollow_mature'],
    heart_diamond: ['high_sculpted', 'soft_rounded', 'lean_flat'],
    pear_strong_lower: ['broad_warm', 'full_apple', 'soft_rounded'],
    mature_sculpted: ['hollow_mature', 'high_sculpted', 'broad_warm', 'lean_flat'],
  };

  const earPools: Record<FaceFamilyId, readonly EarStyleId[]> = {
    oval_balanced: ['classic_medium', 'small_tucked', 'angled_neat'],
    broad_square: ['classic_medium', 'rounded_prominent', 'long_lobed'],
    round_soft: ['rounded_prominent', 'small_tucked', 'classic_medium'],
    long_slender: ['angled_neat', 'long_lobed', 'small_tucked'],
    heart_diamond: ['small_tucked', 'angled_neat', 'classic_medium'],
    pear_strong_lower: ['rounded_prominent', 'long_lobed', 'classic_medium'],
    mature_sculpted: ['long_lobed', 'classic_medium', 'rounded_prominent'],
  };

  const agePools: Record<FaceFamilyId, readonly AgePresentationId[]> = {
    oval_balanced: ['young_adult', 'adult', 'mature'],
    broad_square: ['adult', 'mature', 'young_adult'],
    round_soft: ['young_adult', 'adult', 'mature'],
    long_slender: ['young_adult', 'adult', 'mature'],
    heart_diamond: ['young_adult', 'adult'],
    pear_strong_lower: ['adult', 'mature', 'older_adult'],
    mature_sculpted: ['mature', 'older_adult'],
  };

  const ensureIncludes = <T>(pool: readonly T[], item: T): readonly T[] =>
    pool.includes(item) ? pool : [item, ...pool];

  const defaultAsymmetry = ASYMMETRY_PRESET_IDS[index % ASYMMETRY_PRESET_IDS.length]!;

  return {
    id: s.id,
    label: s.label,
    family: s.family,
    legacyHeadShape: s.legacyHeadShape,
    geometry: harmonizeGeometry(s.geom),
    defaultBlueprint: {
      jawContour: s.jaw,
      cheekStructure: s.cheek,
      eyeShape: s.eye,
      eyeSpacing: s.eyeSpacing,
      eyeScale: s.eyeScale,
      browDesign: s.brow,
      noseDesign: s.nose,
      mouthDesign: s.mouth,
      earStyle: s.ear,
      agePresentation: s.age,
      distinguishingMark: s.mark,
      asymmetryPreset: defaultAsymmetry,
    },
    compatibleEyes: ensureIncludes(eyePools[s.family], s.eye),
    compatibleBrows: ensureIncludes(browPools[s.family], s.brow),
    compatibleNoses: ensureIncludes(nosePools[s.family], s.nose),
    compatibleMouths: ensureIncludes(mouthPools[s.family], s.mouth),
    compatibleEars: ensureIncludes(earPools[s.family], s.ear),
    compatibleCheeks: ensureIncludes(cheekPools[s.family], s.cheek),
    compatibleAges: ensureIncludes(agePools[s.family], s.age),
  };
}

const RAW_FOUNDATION_SEEDS: readonly FoundationSeedTuple[] = [
  // ==========================================================================
  // FAMILY A (ff_01..ff_12): CLASSIC OVAL & SCULPTED BALANCED FACES
  // ==========================================================================
  {
    id: 'ff_01', label: 'Warm Classic Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 104, foreheadHalfW: 69, templeHalfW: 73, cheekHalfW: 75, cheekY: 224, jawHalfW: 59, jawY: 266, chinHalfW: 25, chinY: 298, jawCornerSharpness: 0.25, chinFlatness: 0.2, eyeYOffset: 0, browGapOffset: 0, noseLengthScale: 1.0, noseWidthScale: 0.96, mouthYOffset: 0, mouthWidthScale: 1.0 },
    jaw: 'oval_balanced', cheek: 'soft_rounded', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_curved', nose: 'straight_slender', mouth: 'neutral_relaxed', ear: 'classic_medium', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_02', label: 'High-Brow Poised Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 100, foreheadHalfW: 72, templeHalfW: 74, cheekHalfW: 73, cheekY: 228, jawHalfW: 56, jawY: 268, chinHalfW: 22, chinY: 300, jawCornerSharpness: 0.3, chinFlatness: 0.15, eyeYOffset: 3, browGapOffset: 2, noseLengthScale: 1.08, noseWidthScale: 0.88, mouthYOffset: 2, mouthWidthScale: 0.94 },
    jaw: 'oval_balanced', cheek: 'high_sculpted', eye: 'wide_oval_open', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'high_arched', nose: 'classic_teardrop', mouth: 'full_cupid_bow', ear: 'small_tucked', age: 'young_adult', mark: 'mole_cheek_r',
  },
  {
    id: 'ff_03', label: 'Wide-Set Sunny Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 106, foreheadHalfW: 71, templeHalfW: 75, cheekHalfW: 78, cheekY: 222, jawHalfW: 62, jawY: 264, chinHalfW: 28, chinY: 295, jawCornerSharpness: 0.2, chinFlatness: 0.3, eyeYOffset: -2, browGapOffset: 1, noseLengthScale: 0.92, noseWidthScale: 1.08, mouthYOffset: -2, mouthWidthScale: 1.12 },
    jaw: 'oval_balanced', cheek: 'broad_warm', eye: 'upturned_bright', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'long_sweeping', nose: 'broad_soft', mouth: 'wide_warm_rest', ear: 'classic_medium', age: 'young_adult', mark: 'freckles_bridge',
  },
  {
    id: 'ff_04', label: 'Calm Sleek Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 105, foreheadHalfW: 67, templeHalfW: 71, cheekHalfW: 74, cheekY: 226, jawHalfW: 58, jawY: 268, chinHalfW: 24, chinY: 297, jawCornerSharpness: 0.35, chinFlatness: 0.25, eyeYOffset: 1, browGapOffset: -1, noseLengthScale: 1.04, noseWidthScale: 0.92, mouthYOffset: 1, mouthWidthScale: 0.96 },
    jaw: 'oval_balanced', cheek: 'lean_flat', eye: 'monolid_sleek', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'thick_straight', nose: 'straight_slender', mouth: 'thin_composed', ear: 'angled_neat', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_05', label: 'Gentle Soft-Chin Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 107, foreheadHalfW: 68, templeHalfW: 72, cheekHalfW: 76, cheekY: 224, jawHalfW: 61, jawY: 264, chinHalfW: 29, chinY: 294, jawCornerSharpness: 0.15, chinFlatness: 0.2, eyeYOffset: -1, browGapOffset: 1, noseLengthScale: 0.9, noseWidthScale: 1.02, mouthYOffset: -1, mouthWidthScale: 1.02 },
    jaw: 'oval_balanced', cheek: 'soft_rounded', eye: 'downturned_gentle', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'soft_curved', nose: 'rounded_bulb', mouth: 'gentle_closed_smile', ear: 'rounded_prominent', age: 'adult', mark: 'dimples',
  },
  {
    id: 'ff_06', label: 'Compact Studio Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 109, foreheadHalfW: 66, templeHalfW: 70, cheekHalfW: 72, cheekY: 220, jawHalfW: 55, jawY: 260, chinHalfW: 23, chinY: 289, jawCornerSharpness: 0.28, chinFlatness: 0.22, eyeYOffset: -3, browGapOffset: -1, noseLengthScale: 0.86, noseWidthScale: 0.9, mouthYOffset: -3, mouthWidthScale: 0.92 },
    jaw: 'oval_balanced', cheek: 'soft_rounded', eye: 'compact_warm', eyeSpacing: 'close', eyeScale: 'compact', brow: 'short_compact', nose: 'button_petite', mouth: 'narrow_neat_bow', ear: 'small_tucked', age: 'young_adult', mark: 'none',
  },
  {
    id: 'ff_07', label: 'Defined Cheekbone Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 103, foreheadHalfW: 70, templeHalfW: 73, cheekHalfW: 80, cheekY: 218, jawHalfW: 57, jawY: 266, chinHalfW: 26, chinY: 301, jawCornerSharpness: 0.45, chinFlatness: 0.35, eyeYOffset: 0, browGapOffset: 0, noseLengthScale: 1.12, noseWidthScale: 0.95, mouthYOffset: 2, mouthWidthScale: 1.06 },
    jaw: 'angular_chiseled', cheek: 'high_sculpted', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'sharp_angled', nose: 'aquiline_sculpted', mouth: 'asym_wry_rest', ear: 'angled_neat', age: 'adult', mark: 'mole_lip',
  },
  {
    id: 'ff_08', label: 'Broad-Nosed Friendly Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 104, foreheadHalfW: 72, templeHalfW: 76, cheekHalfW: 79, cheekY: 226, jawHalfW: 64, jawY: 266, chinHalfW: 31, chinY: 298, jawCornerSharpness: 0.3, chinFlatness: 0.35, eyeYOffset: 1, browGapOffset: -1, noseLengthScale: 1.02, noseWidthScale: 1.2, mouthYOffset: 1, mouthWidthScale: 1.14 },
    jaw: 'oval_balanced', cheek: 'broad_warm', eye: 'wide_round', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'bushy_expressive', nose: 'wide_flat_bridge', mouth: 'broad_defined_lips', ear: 'classic_medium', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_09', label: 'Close-Set Focused Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 103, foreheadHalfW: 68, templeHalfW: 72, cheekHalfW: 73, cheekY: 225, jawHalfW: 58, jawY: 267, chinHalfW: 24, chinY: 299, jawCornerSharpness: 0.38, chinFlatness: 0.25, eyeYOffset: 2, browGapOffset: -2, noseLengthScale: 1.1, noseWidthScale: 0.94, mouthYOffset: 2, mouthWidthScale: 0.9 },
    jaw: 'oval_balanced', cheek: 'lean_flat', eye: 'deep_set_focused', eyeSpacing: 'close', eyeScale: 'medium', brow: 'low_heavy', nose: 'prominent_angular', mouth: 'pursed_thoughtful', ear: 'classic_medium', age: 'mature', mark: 'brow_notch',
  },
  {
    id: 'ff_10', label: 'Lush-Lip Warm Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 106, foreheadHalfW: 70, templeHalfW: 74, cheekHalfW: 77, cheekY: 223, jawHalfW: 60, jawY: 265, chinHalfW: 27, chinY: 296, jawCornerSharpness: 0.22, chinFlatness: 0.25, eyeYOffset: -1, browGapOffset: 2, noseLengthScale: 0.96, noseWidthScale: 1.08, mouthYOffset: 0, mouthWidthScale: 1.08 },
    jaw: 'oval_balanced', cheek: 'full_apple', eye: 'heavy_lid_relaxed', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'soft_curved', nose: 'classic_teardrop', mouth: 'plump_lower_lip', ear: 'rounded_prominent', age: 'young_adult', mark: 'under_eye_charm',
  },
  {
    id: 'ff_11', label: 'Pensive Tall-Forehead Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 100, foreheadHalfW: 73, templeHalfW: 75, cheekHalfW: 74, cheekY: 229, jawHalfW: 57, jawY: 270, chinHalfW: 24, chinY: 303, jawCornerSharpness: 0.32, chinFlatness: 0.2, eyeYOffset: 4, browGapOffset: 1, noseLengthScale: 1.06, noseWidthScale: 0.9, mouthYOffset: 4, mouthWidthScale: 0.95 },
    jaw: 'oval_balanced', cheek: 'lean_flat', eye: 'downturned_gentle', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thin_tapered', nose: 'long_narrow', mouth: 'soft_downturn_rest', ear: 'long_lobed', age: 'mature', mark: 'none',
  },
  {
    id: 'ff_12', label: 'Cleft-Chin Balanced Oval', family: 'oval_balanced', legacyHeadShape: 'head_oval',
    geom: { crownY: 104, foreheadHalfW: 71, templeHalfW: 75, cheekHalfW: 76, cheekY: 224, jawHalfW: 62, jawY: 267, chinHalfW: 32, chinY: 300, jawCornerSharpness: 0.42, chinFlatness: 0.45, eyeYOffset: 0, browGapOffset: -1, noseLengthScale: 1.05, noseWidthScale: 1.04, mouthYOffset: 1, mouthWidthScale: 1.04 },
    jaw: 'oval_balanced', cheek: 'broad_warm', eye: 'angular_sharp', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thick_straight', nose: 'hooked_character', mouth: 'neutral_relaxed', ear: 'classic_medium', age: 'adult', mark: 'chin_cleft',
  },

  // ==========================================================================
  // FAMILY B (ff_13..ff_24): BROAD, SQUARE & ARCHITECTURAL STRONG-JAWED FACES
  // ==========================================================================
  {
    id: 'ff_13', label: 'Architectural Square Jaw', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 104, foreheadHalfW: 75, templeHalfW: 77, cheekHalfW: 81, cheekY: 224, jawHalfW: 76, jawY: 266, chinHalfW: 44, chinY: 298, jawCornerSharpness: 0.85, chinFlatness: 0.8, eyeYOffset: 0, browGapOffset: -2, noseLengthScale: 1.04, noseWidthScale: 1.12, mouthYOffset: 1, mouthWidthScale: 1.1 },
    jaw: 'square_strong', cheek: 'broad_warm', eye: 'narrow_hooded', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'thick_straight', nose: 'broad_soft', mouth: 'broad_defined_lips', ear: 'classic_medium', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_14', label: 'Chiseled Wide-Jaw Block', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 105, foreheadHalfW: 76, templeHalfW: 78, cheekHalfW: 83, cheekY: 222, jawHalfW: 80, jawY: 265, chinHalfW: 48, chinY: 296, jawCornerSharpness: 0.92, chinFlatness: 0.88, eyeYOffset: -1, browGapOffset: -3, noseLengthScale: 1.0, noseWidthScale: 1.22, mouthYOffset: 0, mouthWidthScale: 1.16 },
    jaw: 'broad_heavy', cheek: 'broad_warm', eye: 'deep_set_focused', eyeSpacing: 'wide', eyeScale: 'compact', brow: 'low_heavy', nose: 'prominent_angular', mouth: 'thin_composed', ear: 'rounded_prominent', age: 'mature', mark: 'chin_cleft',
  },
  {
    id: 'ff_15', label: 'Sharp Angular Rectangular', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 101, foreheadHalfW: 73, templeHalfW: 75, cheekHalfW: 77, cheekY: 226, jawHalfW: 72, jawY: 271, chinHalfW: 40, chinY: 304, jawCornerSharpness: 0.88, chinFlatness: 0.72, eyeYOffset: 2, browGapOffset: -1, noseLengthScale: 1.14, noseWidthScale: 0.98, mouthYOffset: 3, mouthWidthScale: 1.02 },
    jaw: 'angular_chiseled', cheek: 'lean_flat', eye: 'angular_sharp', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'sharp_angled', nose: 'aquiline_sculpted', mouth: 'neutral_relaxed', ear: 'angled_neat', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_16', label: 'Warm Broad-Cheeked Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 107, foreheadHalfW: 74, templeHalfW: 77, cheekHalfW: 84, cheekY: 224, jawHalfW: 75, jawY: 262, chinHalfW: 42, chinY: 292, jawCornerSharpness: 0.68, chinFlatness: 0.65, eyeYOffset: -2, browGapOffset: 0, noseLengthScale: 0.94, noseWidthScale: 1.18, mouthYOffset: -2, mouthWidthScale: 1.14 },
    jaw: 'square_strong', cheek: 'full_apple', eye: 'compact_warm', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'bushy_expressive', nose: 'rounded_bulb', mouth: 'wide_warm_rest', ear: 'rounded_prominent', age: 'adult', mark: 'dimples',
  },
  {
    id: 'ff_17', label: 'Stoic Heavy-Brow Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 103, foreheadHalfW: 75, templeHalfW: 77, cheekHalfW: 79, cheekY: 225, jawHalfW: 74, jawY: 268, chinHalfW: 45, chinY: 300, jawCornerSharpness: 0.82, chinFlatness: 0.78, eyeYOffset: 1, browGapOffset: -3, noseLengthScale: 1.08, noseWidthScale: 1.16, mouthYOffset: 2, mouthWidthScale: 1.05 },
    jaw: 'square_strong', cheek: 'lean_flat', eye: 'heavy_lid_relaxed', eyeSpacing: 'close', eyeScale: 'medium', brow: 'low_heavy', nose: 'wide_flat_bridge', mouth: 'soft_downturn_rest', ear: 'long_lobed', age: 'mature', mark: 'brow_notch',
  },
  {
    id: 'ff_18', label: 'Compact Youthful Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 109, foreheadHalfW: 72, templeHalfW: 75, cheekHalfW: 78, cheekY: 220, jawHalfW: 70, jawY: 258, chinHalfW: 38, chinY: 288, jawCornerSharpness: 0.72, chinFlatness: 0.65, eyeYOffset: -3, browGapOffset: 0, noseLengthScale: 0.88, noseWidthScale: 1.05, mouthYOffset: -3, mouthWidthScale: 1.02 },
    jaw: 'square_strong', cheek: 'soft_rounded', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'short_compact', nose: 'compact_nub', mouth: 'asym_wry_rest', ear: 'small_tucked', age: 'young_adult', mark: 'freckles_bridge',
  },
  {
    id: 'ff_19', label: 'High-Cheekbone Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 103, foreheadHalfW: 73, templeHalfW: 76, cheekHalfW: 85, cheekY: 215, jawHalfW: 73, jawY: 266, chinHalfW: 41, chinY: 299, jawCornerSharpness: 0.8, chinFlatness: 0.7, eyeYOffset: 0, browGapOffset: 1, noseLengthScale: 1.05, noseWidthScale: 1.0, mouthYOffset: 1, mouthWidthScale: 1.08 },
    jaw: 'angular_chiseled', cheek: 'high_sculpted', eye: 'monolid_sleek', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'thick_straight', nose: 'straight_slender', mouth: 'full_cupid_bow', ear: 'angled_neat', age: 'adult', mark: 'mole_cheek_l',
  },
  {
    id: 'ff_20', label: 'Bold Hook-Nose Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 102, foreheadHalfW: 74, templeHalfW: 76, cheekHalfW: 80, cheekY: 226, jawHalfW: 75, jawY: 269, chinHalfW: 43, chinY: 303, jawCornerSharpness: 0.84, chinFlatness: 0.74, eyeYOffset: 2, browGapOffset: -2, noseLengthScale: 1.18, noseWidthScale: 1.1, mouthYOffset: 3, mouthWidthScale: 1.06 },
    jaw: 'broad_heavy', cheek: 'lean_flat', eye: 'deep_set_focused', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'bushy_expressive', nose: 'hooked_character', mouth: 'broad_defined_lips', ear: 'classic_medium', age: 'mature', mark: 'none',
  },
  {
    id: 'ff_21', label: 'Soft-Cornered Wide Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 106, foreheadHalfW: 75, templeHalfW: 78, cheekHalfW: 83, cheekY: 224, jawHalfW: 74, jawY: 264, chinHalfW: 40, chinY: 295, jawCornerSharpness: 0.58, chinFlatness: 0.6, eyeYOffset: -1, browGapOffset: 1, noseLengthScale: 0.98, noseWidthScale: 1.14, mouthYOffset: 0, mouthWidthScale: 1.12 },
    jaw: 'square_strong', cheek: 'broad_warm', eye: 'wide_oval_open', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'long_sweeping', nose: 'broad_soft', mouth: 'plump_lower_lip', ear: 'classic_medium', age: 'young_adult', mark: 'none',
  },
  {
    id: 'ff_22', label: 'Narrow-Eyed Solid Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 104, foreheadHalfW: 74, templeHalfW: 76, cheekHalfW: 82, cheekY: 223, jawHalfW: 77, jawY: 267, chinHalfW: 46, chinY: 299, jawCornerSharpness: 0.86, chinFlatness: 0.82, eyeYOffset: 0, browGapOffset: -2, noseLengthScale: 1.02, noseWidthScale: 1.18, mouthYOffset: 1, mouthWidthScale: 0.96 },
    jaw: 'broad_heavy', cheek: 'broad_warm', eye: 'narrow_hooded', eyeSpacing: 'close', eyeScale: 'compact', brow: 'thick_straight', nose: 'wide_flat_bridge', mouth: 'pursed_thoughtful', ear: 'rounded_prominent', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_23', label: 'Bright-Eyed Athletic Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 105, foreheadHalfW: 73, templeHalfW: 76, cheekHalfW: 79, cheekY: 221, jawHalfW: 72, jawY: 265, chinHalfW: 39, chinY: 297, jawCornerSharpness: 0.78, chinFlatness: 0.7, eyeYOffset: -1, browGapOffset: 0, noseLengthScale: 0.96, noseWidthScale: 1.06, mouthYOffset: 0, mouthWidthScale: 1.15 },
    jaw: 'angular_chiseled', cheek: 'high_sculpted', eye: 'upturned_bright', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'sharp_angled', nose: 'classic_teardrop', mouth: 'gentle_closed_smile', ear: 'angled_neat', age: 'young_adult', mark: 'chin_cleft',
  },
  {
    id: 'ff_24', label: 'Weathered Craftsman Square', family: 'broad_square', legacyHeadShape: 'head_square',
    geom: { crownY: 104, foreheadHalfW: 75, templeHalfW: 77, cheekHalfW: 82, cheekY: 227, jawHalfW: 78, jawY: 268, chinHalfW: 47, chinY: 301, jawCornerSharpness: 0.85, chinFlatness: 0.8, eyeYOffset: 1, browGapOffset: -2, noseLengthScale: 1.06, noseWidthScale: 1.24, mouthYOffset: 2, mouthWidthScale: 1.1 },
    jaw: 'broad_heavy', cheek: 'broad_warm', eye: 'mature_kind', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'bushy_expressive', nose: 'rounded_bulb', mouth: 'soft_mature_line', ear: 'long_lobed', age: 'older_adult', mark: 'none',
  },

  // ==========================================================================
  // FAMILY C (ff_25..ff_36): ROUND, SOFT & FULL-CHEEKED WARM FACES
  // ==========================================================================
  {
    id: 'ff_25', label: 'Full Apple-Cheek Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 108, foreheadHalfW: 71, templeHalfW: 76, cheekHalfW: 87, cheekY: 224, jawHalfW: 72, jawY: 258, chinHalfW: 34, chinY: 289, jawCornerSharpness: 0.08, chinFlatness: 0.15, eyeYOffset: -2, browGapOffset: 1, noseLengthScale: 0.86, noseWidthScale: 1.06, mouthYOffset: -2, mouthWidthScale: 1.02 },
    jaw: 'round_soft', cheek: 'full_apple', eye: 'wide_round', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'soft_curved', nose: 'button_petite', mouth: 'gentle_closed_smile', ear: 'rounded_prominent', age: 'young_adult', mark: 'dimples',
  },
  {
    id: 'ff_26', label: 'Cozy Moon-Faced Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 109, foreheadHalfW: 73, templeHalfW: 77, cheekHalfW: 88, cheekY: 228, jawHalfW: 75, jawY: 260, chinHalfW: 38, chinY: 291, jawCornerSharpness: 0.06, chinFlatness: 0.2, eyeYOffset: -1, browGapOffset: 0, noseLengthScale: 0.84, noseWidthScale: 1.18, mouthYOffset: -1, mouthWidthScale: 1.1 },
    jaw: 'round_soft', cheek: 'full_apple', eye: 'compact_warm', eyeSpacing: 'wide', eyeScale: 'compact', brow: 'short_compact', nose: 'rounded_bulb', mouth: 'wide_warm_rest', ear: 'rounded_prominent', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_27', label: 'Petite Cherub Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 111, foreheadHalfW: 68, templeHalfW: 72, cheekHalfW: 81, cheekY: 222, jawHalfW: 65, jawY: 256, chinHalfW: 28, chinY: 286, jawCornerSharpness: 0.1, chinFlatness: 0.12, eyeYOffset: -4, browGapOffset: 1, noseLengthScale: 0.8, noseWidthScale: 0.92, mouthYOffset: -4, mouthWidthScale: 0.88 },
    jaw: 'round_soft', cheek: 'full_apple', eye: 'wide_oval_open', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'high_arched', nose: 'upturned_retro', mouth: 'narrow_neat_bow', ear: 'small_tucked', age: 'young_adult', mark: 'freckles_full',
  },
  {
    id: 'ff_28', label: 'Soft Monolid Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 107, foreheadHalfW: 72, templeHalfW: 76, cheekHalfW: 85, cheekY: 225, jawHalfW: 71, jawY: 260, chinHalfW: 33, chinY: 292, jawCornerSharpness: 0.12, chinFlatness: 0.18, eyeYOffset: -1, browGapOffset: 1, noseLengthScale: 0.9, noseWidthScale: 1.08, mouthYOffset: -1, mouthWidthScale: 0.98 },
    jaw: 'round_soft', cheek: 'soft_rounded', eye: 'monolid_sleek', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'thick_straight', nose: 'compact_nub', mouth: 'plump_lower_lip', ear: 'small_tucked', age: 'young_adult', mark: 'none',
  },
  {
    id: 'ff_29', label: 'Kind Downturned Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 107, foreheadHalfW: 71, templeHalfW: 75, cheekHalfW: 84, cheekY: 226, jawHalfW: 70, jawY: 261, chinHalfW: 32, chinY: 293, jawCornerSharpness: 0.12, chinFlatness: 0.18, eyeYOffset: 0, browGapOffset: 2, noseLengthScale: 0.94, noseWidthScale: 1.12, mouthYOffset: 0, mouthWidthScale: 1.02 },
    jaw: 'round_soft', cheek: 'soft_rounded', eye: 'downturned_gentle', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'soft_curved', nose: 'broad_soft', mouth: 'neutral_relaxed', ear: 'classic_medium', age: 'adult', mark: 'mole_cheek_l',
  },
  {
    id: 'ff_30', label: 'Jolly Broad-Smile Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 106, foreheadHalfW: 74, templeHalfW: 78, cheekHalfW: 88, cheekY: 224, jawHalfW: 76, jawY: 261, chinHalfW: 39, chinY: 293, jawCornerSharpness: 0.14, chinFlatness: 0.25, eyeYOffset: -1, browGapOffset: 0, noseLengthScale: 0.96, noseWidthScale: 1.24, mouthYOffset: 0, mouthWidthScale: 1.2 },
    jaw: 'round_soft', cheek: 'broad_warm', eye: 'almond_classic', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'bushy_expressive', nose: 'wide_flat_bridge', mouth: 'broad_defined_lips', ear: 'rounded_prominent', age: 'mature', mark: 'dimples',
  },
  {
    id: 'ff_31', label: 'Lush-Lip Button Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 108, foreheadHalfW: 70, templeHalfW: 74, cheekHalfW: 83, cheekY: 223, jawHalfW: 68, jawY: 259, chinHalfW: 30, chinY: 290, jawCornerSharpness: 0.1, chinFlatness: 0.15, eyeYOffset: -2, browGapOffset: 1, noseLengthScale: 0.88, noseWidthScale: 1.04, mouthYOffset: -1, mouthWidthScale: 1.06 },
    jaw: 'round_soft', cheek: 'full_apple', eye: 'upturned_bright', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'long_sweeping', nose: 'button_petite', mouth: 'full_cupid_bow', ear: 'small_tucked', age: 'young_adult', mark: 'mole_lip',
  },
  {
    id: 'ff_32', label: 'Dreamy Half-Lid Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 106, foreheadHalfW: 72, templeHalfW: 76, cheekHalfW: 84, cheekY: 227, jawHalfW: 71, jawY: 262, chinHalfW: 34, chinY: 294, jawCornerSharpness: 0.15, chinFlatness: 0.22, eyeYOffset: 1, browGapOffset: 1, noseLengthScale: 0.95, noseWidthScale: 1.1, mouthYOffset: 1, mouthWidthScale: 0.96 },
    jaw: 'round_soft', cheek: 'soft_rounded', eye: 'heavy_lid_relaxed', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_curved', nose: 'classic_teardrop', mouth: 'soft_downturn_rest', ear: 'classic_medium', age: 'adult', mark: 'under_eye_charm',
  },
  {
    id: 'ff_33', label: 'Close-Set Cozy Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 108, foreheadHalfW: 69, templeHalfW: 74, cheekHalfW: 82, cheekY: 224, jawHalfW: 69, jawY: 258, chinHalfW: 32, chinY: 289, jawCornerSharpness: 0.12, chinFlatness: 0.2, eyeYOffset: -2, browGapOffset: -1, noseLengthScale: 0.86, noseWidthScale: 1.02, mouthYOffset: -2, mouthWidthScale: 0.92 },
    jaw: 'round_soft', cheek: 'full_apple', eye: 'wide_round', eyeSpacing: 'close', eyeScale: 'medium', brow: 'thick_straight', nose: 'compact_nub', mouth: 'pursed_thoughtful', ear: 'rounded_prominent', age: 'young_adult', mark: 'freckles_bridge',
  },
  {
    id: 'ff_34', label: 'Wry Cheeky Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 107, foreheadHalfW: 71, templeHalfW: 75, cheekHalfW: 85, cheekY: 222, jawHalfW: 70, jawY: 259, chinHalfW: 31, chinY: 291, jawCornerSharpness: 0.16, chinFlatness: 0.18, eyeYOffset: -1, browGapOffset: 0, noseLengthScale: 0.92, noseWidthScale: 1.08, mouthYOffset: -1, mouthWidthScale: 1.08 },
    jaw: 'round_soft', cheek: 'broad_warm', eye: 'narrow_hooded', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'sharp_angled', nose: 'rounded_bulb', mouth: 'asym_wry_rest', ear: 'classic_medium', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_35', label: 'Warm Auntie Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 106, foreheadHalfW: 72, templeHalfW: 76, cheekHalfW: 86, cheekY: 228, jawHalfW: 73, jawY: 262, chinHalfW: 36, chinY: 294, jawCornerSharpness: 0.12, chinFlatness: 0.24, eyeYOffset: 0, browGapOffset: 1, noseLengthScale: 0.96, noseWidthScale: 1.15, mouthYOffset: 1, mouthWidthScale: 1.08 },
    jaw: 'round_soft', cheek: 'full_apple', eye: 'mature_kind', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_mature', nose: 'broad_soft', mouth: 'gentle_closed_smile', ear: 'long_lobed', age: 'mature', mark: 'mole_cheek_r',
  },
  {
    id: 'ff_36', label: 'Plush Soft-Chin Round', family: 'round_soft', legacyHeadShape: 'head_round',
    geom: { crownY: 109, foreheadHalfW: 73, templeHalfW: 77, cheekHalfW: 87, cheekY: 226, jawHalfW: 75, jawY: 262, chinHalfW: 40, chinY: 295, jawCornerSharpness: 0.1, chinFlatness: 0.28, eyeYOffset: -1, browGapOffset: 0, noseLengthScale: 0.92, noseWidthScale: 1.16, mouthYOffset: 0, mouthWidthScale: 1.04 },
    jaw: 'round_soft', cheek: 'broad_warm', eye: 'compact_warm', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'soft_curved', nose: 'classic_teardrop', mouth: 'thin_composed', ear: 'rounded_prominent', age: 'adult', mark: 'none',
  },

  // ==========================================================================
  // FAMILY D (ff_37..ff_48): LONG, SLENDER & NARROW-FACED PROFILES
  // ==========================================================================
  {
    id: 'ff_37', label: 'Slender Aristocratic Long', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 100, foreheadHalfW: 63, templeHalfW: 67, cheekHalfW: 67, cheekY: 228, jawHalfW: 52, jawY: 272, chinHalfW: 22, chinY: 307, jawCornerSharpness: 0.35, chinFlatness: 0.2, eyeYOffset: 2, browGapOffset: 1, noseLengthScale: 1.22, noseWidthScale: 0.82, mouthYOffset: 5, mouthWidthScale: 0.9 },
    jaw: 'long_slender', cheek: 'lean_flat', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thin_tapered', nose: 'long_narrow', mouth: 'thin_composed', ear: 'angled_neat', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_38', label: 'Narrow Aquiline Poet', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 100, foreheadHalfW: 62, templeHalfW: 66, cheekHalfW: 68, cheekY: 224, jawHalfW: 51, jawY: 273, chinHalfW: 20, chinY: 308, jawCornerSharpness: 0.42, chinFlatness: 0.18, eyeYOffset: 1, browGapOffset: 0, noseLengthScale: 1.24, noseWidthScale: 0.88, mouthYOffset: 5, mouthWidthScale: 0.92 },
    jaw: 'long_slender', cheek: 'high_sculpted', eye: 'deep_set_focused', eyeSpacing: 'close', eyeScale: 'medium', brow: 'long_sweeping', nose: 'aquiline_sculpted', mouth: 'soft_downturn_rest', ear: 'long_lobed', age: 'mature', mark: 'none',
  },
  {
    id: 'ff_39', label: 'Tall Sleek Monolid', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 101, foreheadHalfW: 65, templeHalfW: 68, cheekHalfW: 70, cheekY: 226, jawHalfW: 55, jawY: 272, chinHalfW: 24, chinY: 306, jawCornerSharpness: 0.38, chinFlatness: 0.25, eyeYOffset: 2, browGapOffset: 0, noseLengthScale: 1.16, noseWidthScale: 0.86, mouthYOffset: 4, mouthWidthScale: 0.96 },
    jaw: 'long_slender', cheek: 'lean_flat', eye: 'monolid_sleek', eyeSpacing: 'wide', eyeScale: 'compact', brow: 'thick_straight', nose: 'straight_slender', mouth: 'neutral_relaxed', ear: 'small_tucked', age: 'young_adult', mark: 'mole_cheek_r',
  },
  {
    id: 'ff_40', label: 'Angular Narrow Runway', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 101, foreheadHalfW: 64, templeHalfW: 67, cheekHalfW: 72, cheekY: 218, jawHalfW: 54, jawY: 271, chinHalfW: 25, chinY: 306, jawCornerSharpness: 0.65, chinFlatness: 0.45, eyeYOffset: 1, browGapOffset: 1, noseLengthScale: 1.18, noseWidthScale: 0.84, mouthYOffset: 4, mouthWidthScale: 1.04 },
    jaw: 'angular_chiseled', cheek: 'high_sculpted', eye: 'angular_sharp', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'sharp_angled', nose: 'prominent_angular', mouth: 'full_cupid_bow', ear: 'angled_neat', age: 'young_adult', mark: 'none',
  },
  {
    id: 'ff_41', label: 'Long-Jawed Calm Scholar', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 100, foreheadHalfW: 66, templeHalfW: 69, cheekHalfW: 69, cheekY: 229, jawHalfW: 59, jawY: 274, chinHalfW: 30, chinY: 307, jawCornerSharpness: 0.55, chinFlatness: 0.5, eyeYOffset: 3, browGapOffset: -1, noseLengthScale: 1.2, noseWidthScale: 0.95, mouthYOffset: 5, mouthWidthScale: 0.98 },
    jaw: 'long_slender', cheek: 'lean_flat', eye: 'heavy_lid_relaxed', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'low_heavy', nose: 'hooked_character', mouth: 'pursed_thoughtful', ear: 'long_lobed', age: 'mature', mark: 'none',
  },
  {
    id: 'ff_42', label: 'Graceful Narrow Oval', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 101, foreheadHalfW: 64, templeHalfW: 68, cheekHalfW: 69, cheekY: 225, jawHalfW: 53, jawY: 270, chinHalfW: 21, chinY: 305, jawCornerSharpness: 0.24, chinFlatness: 0.16, eyeYOffset: 1, browGapOffset: 2, noseLengthScale: 1.12, noseWidthScale: 0.86, mouthYOffset: 4, mouthWidthScale: 0.94 },
    jaw: 'long_slender', cheek: 'soft_rounded', eye: 'wide_oval_open', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'high_arched', nose: 'classic_teardrop', mouth: 'narrow_neat_bow', ear: 'small_tucked', age: 'young_adult', mark: 'freckles_bridge',
  },
  {
    id: 'ff_43', label: 'Lean Hooded-Eye Long', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 100, foreheadHalfW: 65, templeHalfW: 68, cheekHalfW: 68, cheekY: 227, jawHalfW: 56, jawY: 273, chinHalfW: 27, chinY: 307, jawCornerSharpness: 0.48, chinFlatness: 0.4, eyeYOffset: 2, browGapOffset: -2, noseLengthScale: 1.22, noseWidthScale: 0.92, mouthYOffset: 5, mouthWidthScale: 1.02 },
    jaw: 'long_slender', cheek: 'hollow_mature', eye: 'narrow_hooded', eyeSpacing: 'close', eyeScale: 'compact', brow: 'thick_straight', nose: 'long_narrow', mouth: 'asym_wry_rest', ear: 'angled_neat', age: 'adult', mark: 'chin_cleft',
  },
  {
    id: 'ff_44', label: 'Gentle Elongated Dreamer', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 101, foreheadHalfW: 63, templeHalfW: 67, cheekHalfW: 69, cheekY: 228, jawHalfW: 54, jawY: 271, chinHalfW: 23, chinY: 305, jawCornerSharpness: 0.26, chinFlatness: 0.2, eyeYOffset: 2, browGapOffset: 1, noseLengthScale: 1.15, noseWidthScale: 0.9, mouthYOffset: 4, mouthWidthScale: 0.96 },
    jaw: 'long_slender', cheek: 'lean_flat', eye: 'downturned_gentle', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_curved', nose: 'straight_slender', mouth: 'plump_lower_lip', ear: 'classic_medium', age: 'young_adult', mark: 'under_eye_charm',
  },
  {
    id: 'ff_45', label: 'Narrow Sculpted Barista', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 102, foreheadHalfW: 65, templeHalfW: 68, cheekHalfW: 71, cheekY: 223, jawHalfW: 56, jawY: 270, chinHalfW: 26, chinY: 304, jawCornerSharpness: 0.52, chinFlatness: 0.35, eyeYOffset: 0, browGapOffset: 0, noseLengthScale: 1.14, noseWidthScale: 0.94, mouthYOffset: 3, mouthWidthScale: 1.06 },
    jaw: 'angular_chiseled', cheek: 'high_sculpted', eye: 'upturned_bright', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'long_sweeping', nose: 'aquiline_sculpted', mouth: 'wide_warm_rest', ear: 'angled_neat', age: 'adult', mark: 'brow_notch',
  },
  {
    id: 'ff_46', label: 'High-Crown Narrow Chin', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 100, foreheadHalfW: 67, templeHalfW: 70, cheekHalfW: 68, cheekY: 229, jawHalfW: 51, jawY: 272, chinHalfW: 19, chinY: 306, jawCornerSharpness: 0.3, chinFlatness: 0.14, eyeYOffset: 4, browGapOffset: 2, noseLengthScale: 1.18, noseWidthScale: 0.85, mouthYOffset: 5, mouthWidthScale: 0.9 },
    jaw: 'long_slender', cheek: 'lean_flat', eye: 'compact_warm', eyeSpacing: 'close', eyeScale: 'compact', brow: 'thin_tapered', nose: 'long_narrow', mouth: 'gentle_closed_smile', ear: 'small_tucked', age: 'adult', mark: 'mole_cheek_l',
  },
  {
    id: 'ff_47', label: 'Long Tapered Musician', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 101, foreheadHalfW: 64, templeHalfW: 67, cheekHalfW: 70, cheekY: 224, jawHalfW: 53, jawY: 271, chinHalfW: 23, chinY: 306, jawCornerSharpness: 0.36, chinFlatness: 0.24, eyeYOffset: 1, browGapOffset: -1, noseLengthScale: 1.2, noseWidthScale: 0.96, mouthYOffset: 4, mouthWidthScale: 1.02 },
    jaw: 'long_slender', cheek: 'hollow_mature', eye: 'heavy_lid_relaxed', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'bushy_expressive', nose: 'hooked_character', mouth: 'neutral_relaxed', ear: 'long_lobed', age: 'mature', mark: 'none',
  },
  {
    id: 'ff_48', label: 'Sleek Rectangular Narrow', family: 'long_slender', legacyHeadShape: 'head_long',
    geom: { crownY: 101, foreheadHalfW: 66, templeHalfW: 69, cheekHalfW: 69, cheekY: 227, jawHalfW: 61, jawY: 273, chinHalfW: 34, chinY: 307, jawCornerSharpness: 0.72, chinFlatness: 0.65, eyeYOffset: 2, browGapOffset: -1, noseLengthScale: 1.16, noseWidthScale: 0.98, mouthYOffset: 5, mouthWidthScale: 1.0 },
    jaw: 'angular_chiseled', cheek: 'lean_flat', eye: 'narrow_hooded', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'sharp_angled', nose: 'prominent_angular', mouth: 'thin_composed', ear: 'angled_neat', age: 'adult', mark: 'none',
  },

  // ==========================================================================
  // FAMILY E (ff_49..ff_60): HEART, TAPERED & HIGH-CHEEKBONE DIAMOND FACES
  // ==========================================================================
  {
    id: 'ff_49', label: 'Delicate Pointed Heart', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 105, foreheadHalfW: 74, templeHalfW: 76, cheekHalfW: 79, cheekY: 218, jawHalfW: 48, jawY: 263, chinHalfW: 15, chinY: 296, jawCornerSharpness: 0.22, chinFlatness: 0.08, eyeYOffset: -1, browGapOffset: 2, noseLengthScale: 0.9, noseWidthScale: 0.84, mouthYOffset: 0, mouthWidthScale: 0.92 },
    jaw: 'tapered_heart', cheek: 'high_sculpted', eye: 'upturned_bright', eyeSpacing: 'wide', eyeScale: 'large', brow: 'high_arched', nose: 'upturned_retro', mouth: 'narrow_neat_bow', ear: 'small_tucked', age: 'young_adult', mark: 'none',
  },
  {
    id: 'ff_50', label: 'High-Cheekbone Diamond', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 104, foreheadHalfW: 64, templeHalfW: 70, cheekHalfW: 84, cheekY: 216, jawHalfW: 51, jawY: 264, chinHalfW: 16, chinY: 299, jawCornerSharpness: 0.48, chinFlatness: 0.1, eyeYOffset: 0, browGapOffset: 1, noseLengthScale: 1.04, noseWidthScale: 0.86, mouthYOffset: 1, mouthWidthScale: 0.98 },
    jaw: 'diamond_pointed', cheek: 'high_sculpted', eye: 'angular_sharp', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'sharp_angled', nose: 'straight_slender', mouth: 'full_cupid_bow', ear: 'angled_neat', age: 'adult', mark: 'mole_cheek_r',
  },
  {
    id: 'ff_51', label: 'Bright Pixie Heart', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 108, foreheadHalfW: 73, templeHalfW: 75, cheekHalfW: 77, cheekY: 218, jawHalfW: 47, jawY: 259, chinHalfW: 14, chinY: 290, jawCornerSharpness: 0.2, chinFlatness: 0.06, eyeYOffset: -3, browGapOffset: 2, noseLengthScale: 0.82, noseWidthScale: 0.84, mouthYOffset: -2, mouthWidthScale: 0.9 },
    jaw: 'tapered_heart', cheek: 'soft_rounded', eye: 'wide_round', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'thin_tapered', nose: 'button_petite', mouth: 'gentle_closed_smile', ear: 'small_tucked', age: 'young_adult', mark: 'freckles_full',
  },
  {
    id: 'ff_52', label: 'Sleek Fox-Eye Diamond', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 104, foreheadHalfW: 66, templeHalfW: 72, cheekHalfW: 83, cheekY: 215, jawHalfW: 50, jawY: 265, chinHalfW: 17, chinY: 298, jawCornerSharpness: 0.44, chinFlatness: 0.12, eyeYOffset: 0, browGapOffset: 1, noseLengthScale: 1.02, noseWidthScale: 0.85, mouthYOffset: 1, mouthWidthScale: 1.02 },
    jaw: 'diamond_pointed', cheek: 'high_sculpted', eye: 'monolid_sleek', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'long_sweeping', nose: 'straight_slender', mouth: 'asym_wry_rest', ear: 'angled_neat', age: 'young_adult', mark: 'mole_lip',
  },
  {
    id: 'ff_53', label: 'Soft-Tapered Heart', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 106, foreheadHalfW: 74, templeHalfW: 76, cheekHalfW: 80, cheekY: 221, jawHalfW: 52, jawY: 262, chinHalfW: 19, chinY: 294, jawCornerSharpness: 0.16, chinFlatness: 0.14, eyeYOffset: -1, browGapOffset: 1, noseLengthScale: 0.92, noseWidthScale: 0.94, mouthYOffset: -1, mouthWidthScale: 1.04 },
    jaw: 'tapered_heart', cheek: 'full_apple', eye: 'wide_oval_open', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'soft_curved', nose: 'classic_teardrop', mouth: 'plump_lower_lip', ear: 'classic_medium', age: 'young_adult', mark: 'dimples',
  },
  {
    id: 'ff_54', label: 'Sculpted Narrow Diamond', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 102, foreheadHalfW: 63, templeHalfW: 69, cheekHalfW: 81, cheekY: 217, jawHalfW: 49, jawY: 267, chinHalfW: 16, chinY: 302, jawCornerSharpness: 0.52, chinFlatness: 0.1, eyeYOffset: 1, browGapOffset: 0, noseLengthScale: 1.12, noseWidthScale: 0.84, mouthYOffset: 3, mouthWidthScale: 0.94 },
    jaw: 'diamond_pointed', cheek: 'lean_flat', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thin_tapered', nose: 'long_narrow', mouth: 'pursed_thoughtful', ear: 'angled_neat', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_55', label: 'Wide-Forehead Artist Heart', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 102, foreheadHalfW: 76, templeHalfW: 77, cheekHalfW: 78, cheekY: 222, jawHalfW: 49, jawY: 264, chinHalfW: 16, chinY: 297, jawCornerSharpness: 0.25, chinFlatness: 0.1, eyeYOffset: 1, browGapOffset: 2, noseLengthScale: 0.96, noseWidthScale: 0.88, mouthYOffset: 1, mouthWidthScale: 0.96 },
    jaw: 'tapered_heart', cheek: 'soft_rounded', eye: 'downturned_gentle', eyeSpacing: 'wide', eyeScale: 'large', brow: 'high_arched', nose: 'upturned_retro', mouth: 'neutral_relaxed', ear: 'small_tucked', age: 'young_adult', mark: 'under_eye_charm',
  },
  {
    id: 'ff_56', label: 'Bold-Brow Tapered Heart', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 105, foreheadHalfW: 73, templeHalfW: 76, cheekHalfW: 81, cheekY: 219, jawHalfW: 51, jawY: 263, chinHalfW: 18, chinY: 296, jawCornerSharpness: 0.32, chinFlatness: 0.14, eyeYOffset: -1, browGapOffset: -1, noseLengthScale: 0.98, noseWidthScale: 0.96, mouthYOffset: 0, mouthWidthScale: 1.06 },
    jaw: 'tapered_heart', cheek: 'high_sculpted', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thick_straight', nose: 'classic_teardrop', mouth: 'full_cupid_bow', ear: 'classic_medium', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_57', label: 'Sharp Cheek Diamond', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 103, foreheadHalfW: 65, templeHalfW: 71, cheekHalfW: 86, cheekY: 214, jawHalfW: 52, jawY: 266, chinHalfW: 18, chinY: 301, jawCornerSharpness: 0.54, chinFlatness: 0.15, eyeYOffset: 0, browGapOffset: 0, noseLengthScale: 1.08, noseWidthScale: 0.9, mouthYOffset: 2, mouthWidthScale: 1.0 },
    jaw: 'diamond_pointed', cheek: 'high_sculpted', eye: 'narrow_hooded', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'sharp_angled', nose: 'aquiline_sculpted', mouth: 'thin_composed', ear: 'angled_neat', age: 'adult', mark: 'mole_cheek_l',
  },
  {
    id: 'ff_58', label: 'Close-Set Sparkling Heart', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 106, foreheadHalfW: 72, templeHalfW: 75, cheekHalfW: 78, cheekY: 220, jawHalfW: 48, jawY: 261, chinHalfW: 16, chinY: 293, jawCornerSharpness: 0.24, chinFlatness: 0.1, eyeYOffset: -2, browGapOffset: 1, noseLengthScale: 0.88, noseWidthScale: 0.86, mouthYOffset: -1, mouthWidthScale: 0.92 },
    jaw: 'tapered_heart', cheek: 'soft_rounded', eye: 'compact_warm', eyeSpacing: 'close', eyeScale: 'medium', brow: 'short_compact', nose: 'compact_nub', mouth: 'wide_warm_rest', ear: 'small_tucked', age: 'young_adult', mark: 'freckles_bridge',
  },
  {
    id: 'ff_59', label: 'Calm Half-Lid Diamond', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 103, foreheadHalfW: 65, templeHalfW: 71, cheekHalfW: 83, cheekY: 218, jawHalfW: 50, jawY: 266, chinHalfW: 17, chinY: 300, jawCornerSharpness: 0.42, chinFlatness: 0.12, eyeYOffset: 1, browGapOffset: 1, noseLengthScale: 1.05, noseWidthScale: 0.88, mouthYOffset: 2, mouthWidthScale: 0.98 },
    jaw: 'diamond_pointed', cheek: 'lean_flat', eye: 'heavy_lid_relaxed', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'long_sweeping', nose: 'straight_slender', mouth: 'soft_downturn_rest', ear: 'classic_medium', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_60', label: 'Lively Upturned Heart', family: 'heart_diamond', legacyHeadShape: 'head_heart',
    geom: { crownY: 105, foreheadHalfW: 74, templeHalfW: 76, cheekHalfW: 81, cheekY: 217, jawHalfW: 50, jawY: 262, chinHalfW: 16, chinY: 295, jawCornerSharpness: 0.28, chinFlatness: 0.1, eyeYOffset: -1, browGapOffset: 2, noseLengthScale: 0.92, noseWidthScale: 0.9, mouthYOffset: 0, mouthWidthScale: 1.08 },
    jaw: 'tapered_heart', cheek: 'high_sculpted', eye: 'upturned_bright', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'high_arched', nose: 'button_petite', mouth: 'asym_wry_rest', ear: 'small_tucked', age: 'young_adult', mark: 'dimples',
  },

  // ==========================================================================
  // FAMILY F (ff_61..ff_72): PEAR, WIDE-JAWED & CHARACTERFUL LOWER-FACE SILHOUETTES
  // ==========================================================================
  {
    id: 'ff_61', label: 'Warm Pear-Contour Neighbour', family: 'pear_strong_lower', legacyHeadShape: 'head_round',
    geom: { crownY: 106, foreheadHalfW: 63, templeHalfW: 68, cheekHalfW: 82, cheekY: 232, jawHalfW: 79, jawY: 266, chinHalfW: 42, chinY: 296, jawCornerSharpness: 0.28, chinFlatness: 0.35, eyeYOffset: -1, browGapOffset: 0, noseLengthScale: 0.96, noseWidthScale: 1.18, mouthYOffset: 1, mouthWidthScale: 1.12 },
    jaw: 'pear_full', cheek: 'broad_warm', eye: 'downturned_gentle', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_curved', nose: 'rounded_bulb', mouth: 'wide_warm_rest', ear: 'rounded_prominent', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_62', label: 'Stout Lower-Jaw Baker', family: 'pear_strong_lower', legacyHeadShape: 'head_square',
    geom: { crownY: 105, foreheadHalfW: 64, templeHalfW: 69, cheekHalfW: 84, cheekY: 234, jawHalfW: 82, jawY: 267, chinHalfW: 46, chinY: 298, jawCornerSharpness: 0.45, chinFlatness: 0.55, eyeYOffset: 0, browGapOffset: -1, noseLengthScale: 0.98, noseWidthScale: 1.24, mouthYOffset: 1, mouthWidthScale: 1.18 },
    jaw: 'pear_full', cheek: 'full_apple', eye: 'compact_warm', eyeSpacing: 'wide', eyeScale: 'compact', brow: 'bushy_expressive', nose: 'wide_flat_bridge', mouth: 'broad_defined_lips', ear: 'rounded_prominent', age: 'mature', mark: 'dimples',
  },
  {
    id: 'ff_63', label: 'Narrow-Brow Heavy-Jaw', family: 'pear_strong_lower', legacyHeadShape: 'head_square',
    geom: { crownY: 104, foreheadHalfW: 62, templeHalfW: 67, cheekHalfW: 79, cheekY: 232, jawHalfW: 77, jawY: 269, chinHalfW: 44, chinY: 301, jawCornerSharpness: 0.62, chinFlatness: 0.6, eyeYOffset: 1, browGapOffset: -2, noseLengthScale: 1.06, noseWidthScale: 1.12, mouthYOffset: 2, mouthWidthScale: 1.04 },
    jaw: 'broad_heavy', cheek: 'broad_warm', eye: 'deep_set_focused', eyeSpacing: 'close', eyeScale: 'compact', brow: 'low_heavy', nose: 'prominent_angular', mouth: 'soft_downturn_rest', ear: 'classic_medium', age: 'mature', mark: 'chin_cleft',
  },
  {
    id: 'ff_64', label: 'Friendly Cushion-Cheek Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_round',
    geom: { crownY: 107, foreheadHalfW: 65, templeHalfW: 70, cheekHalfW: 85, cheekY: 231, jawHalfW: 78, jawY: 263, chinHalfW: 38, chinY: 293, jawCornerSharpness: 0.2, chinFlatness: 0.28, eyeYOffset: -2, browGapOffset: 1, noseLengthScale: 0.9, noseWidthScale: 1.14, mouthYOffset: -1, mouthWidthScale: 1.08 },
    jaw: 'pear_full', cheek: 'full_apple', eye: 'wide_round', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'short_compact', nose: 'compact_nub', mouth: 'gentle_closed_smile', ear: 'rounded_prominent', age: 'adult', mark: 'freckles_bridge',
  },
  {
    id: 'ff_65', label: 'Relaxed Wide-Chin Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_square',
    geom: { crownY: 105, foreheadHalfW: 65, templeHalfW: 70, cheekHalfW: 83, cheekY: 233, jawHalfW: 80, jawY: 268, chinHalfW: 48, chinY: 299, jawCornerSharpness: 0.4, chinFlatness: 0.58, eyeYOffset: 0, browGapOffset: 0, noseLengthScale: 1.02, noseWidthScale: 1.16, mouthYOffset: 1, mouthWidthScale: 1.1 },
    jaw: 'pear_full', cheek: 'broad_warm', eye: 'heavy_lid_relaxed', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'thick_straight', nose: 'broad_soft', mouth: 'neutral_relaxed', ear: 'long_lobed', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_66', label: 'Characterful Hook-Nose Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_square',
    geom: { crownY: 103, foreheadHalfW: 63, templeHalfW: 68, cheekHalfW: 80, cheekY: 234, jawHalfW: 78, jawY: 270, chinHalfW: 43, chinY: 302, jawCornerSharpness: 0.52, chinFlatness: 0.48, eyeYOffset: 1, browGapOffset: -2, noseLengthScale: 1.16, noseWidthScale: 1.12, mouthYOffset: 3, mouthWidthScale: 1.06 },
    jaw: 'broad_heavy', cheek: 'broad_warm', eye: 'narrow_hooded', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'bushy_expressive', nose: 'hooked_character', mouth: 'asym_wry_rest', ear: 'long_lobed', age: 'mature', mark: 'brow_notch',
  },
  {
    id: 'ff_67', label: 'Plump-Lip Soft Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_round',
    geom: { crownY: 107, foreheadHalfW: 64, templeHalfW: 69, cheekHalfW: 84, cheekY: 230, jawHalfW: 77, jawY: 264, chinHalfW: 39, chinY: 294, jawCornerSharpness: 0.22, chinFlatness: 0.3, eyeYOffset: -1, browGapOffset: 1, noseLengthScale: 0.94, noseWidthScale: 1.14, mouthYOffset: 0, mouthWidthScale: 1.1 },
    jaw: 'pear_full', cheek: 'soft_rounded', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'large', brow: 'soft_curved', nose: 'rounded_bulb', mouth: 'plump_lower_lip', ear: 'classic_medium', age: 'adult', mark: 'mole_cheek_r',
  },
  {
    id: 'ff_68', label: 'Sturdy Low-Cheek Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_square',
    geom: { crownY: 106, foreheadHalfW: 66, templeHalfW: 71, cheekHalfW: 85, cheekY: 236, jawHalfW: 81, jawY: 266, chinHalfW: 46, chinY: 296, jawCornerSharpness: 0.38, chinFlatness: 0.5, eyeYOffset: -1, browGapOffset: -1, noseLengthScale: 0.96, noseWidthScale: 1.22, mouthYOffset: 0, mouthWidthScale: 1.14 },
    jaw: 'pear_full', cheek: 'broad_warm', eye: 'compact_warm', eyeSpacing: 'close', eyeScale: 'compact', brow: 'low_heavy', nose: 'wide_flat_bridge', mouth: 'thin_composed', ear: 'rounded_prominent', age: 'mature', mark: 'none',
  },
  {
    id: 'ff_69', label: 'Sleek Lower-Jaw Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_round',
    geom: { crownY: 105, foreheadHalfW: 64, templeHalfW: 69, cheekHalfW: 81, cheekY: 231, jawHalfW: 76, jawY: 266, chinHalfW: 41, chinY: 297, jawCornerSharpness: 0.34, chinFlatness: 0.38, eyeYOffset: 0, browGapOffset: 0, noseLengthScale: 1.0, noseWidthScale: 1.08, mouthYOffset: 1, mouthWidthScale: 1.02 },
    jaw: 'pear_full', cheek: 'soft_rounded', eye: 'monolid_sleek', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'thick_straight', nose: 'broad_soft', mouth: 'pursed_thoughtful', ear: 'small_tucked', age: 'adult', mark: 'none',
  },
  {
    id: 'ff_70', label: 'Warm Storyteller Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_round',
    geom: { crownY: 105, foreheadHalfW: 65, templeHalfW: 70, cheekHalfW: 85, cheekY: 233, jawHalfW: 80, jawY: 267, chinHalfW: 44, chinY: 298, jawCornerSharpness: 0.3, chinFlatness: 0.42, eyeYOffset: 0, browGapOffset: 1, noseLengthScale: 1.02, noseWidthScale: 1.2, mouthYOffset: 1, mouthWidthScale: 1.16 },
    jaw: 'pear_full', cheek: 'full_apple', eye: 'mature_kind', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_mature', nose: 'rounded_bulb', mouth: 'soft_mature_line', ear: 'long_lobed', age: 'older_adult', mark: 'dimples',
  },
  {
    id: 'ff_71', label: 'Broad-Chin Composed Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_square',
    geom: { crownY: 104, foreheadHalfW: 63, templeHalfW: 68, cheekHalfW: 80, cheekY: 234, jawHalfW: 79, jawY: 269, chinHalfW: 50, chinY: 300, jawCornerSharpness: 0.56, chinFlatness: 0.72, eyeYOffset: 1, browGapOffset: -1, noseLengthScale: 1.04, noseWidthScale: 1.14, mouthYOffset: 2, mouthWidthScale: 1.06 },
    jaw: 'broad_heavy', cheek: 'broad_warm', eye: 'angular_sharp', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'sharp_angled', nose: 'prominent_angular', mouth: 'neutral_relaxed', ear: 'classic_medium', age: 'adult', mark: 'chin_cleft',
  },
  {
    id: 'ff_72', label: 'Gentle Full-Jaw Pear', family: 'pear_strong_lower', legacyHeadShape: 'head_round',
    geom: { crownY: 106, foreheadHalfW: 66, templeHalfW: 71, cheekHalfW: 84, cheekY: 232, jawHalfW: 78, jawY: 265, chinHalfW: 42, chinY: 295, jawCornerSharpness: 0.25, chinFlatness: 0.34, eyeYOffset: -1, browGapOffset: 1, noseLengthScale: 0.94, noseWidthScale: 1.1, mouthYOffset: 0, mouthWidthScale: 1.04 },
    jaw: 'pear_full', cheek: 'soft_rounded', eye: 'downturned_gentle', eyeSpacing: 'wide', eyeScale: 'large', brow: 'long_sweeping', nose: 'classic_teardrop', mouth: 'full_cupid_bow', ear: 'rounded_prominent', age: 'adult', mark: 'mole_cheek_l',
  },

  // ==========================================================================
  // FAMILY G (ff_73..ff_84): MATURE, SCULPTED & ELDER DISTINGUISHED FACES
  // ==========================================================================
  {
    id: 'ff_73', label: 'Dignified Elder Oval', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 102, foreheadHalfW: 68, templeHalfW: 72, cheekHalfW: 75, cheekY: 226, jawHalfW: 61, jawY: 269, chinHalfW: 28, chinY: 302, jawCornerSharpness: 0.36, chinFlatness: 0.32, eyeYOffset: 1, browGapOffset: 1, noseLengthScale: 1.14, noseWidthScale: 1.04, mouthYOffset: 3, mouthWidthScale: 1.04 },
    jaw: 'sculpted_mature', cheek: 'hollow_mature', eye: 'mature_kind', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_mature', nose: 'aquiline_sculpted', mouth: 'soft_mature_line', ear: 'long_lobed', age: 'older_adult', mark: 'none',
  },
  {
    id: 'ff_74', label: 'Grandfather Broad Elder', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 104, foreheadHalfW: 74, templeHalfW: 77, cheekHalfW: 83, cheekY: 227, jawHalfW: 75, jawY: 268, chinHalfW: 42, chinY: 300, jawCornerSharpness: 0.62, chinFlatness: 0.58, eyeYOffset: 1, browGapOffset: -1, noseLengthScale: 1.1, noseWidthScale: 1.24, mouthYOffset: 2, mouthWidthScale: 1.14 },
    jaw: 'square_strong', cheek: 'broad_warm', eye: 'mature_kind', eyeSpacing: 'wide', eyeScale: 'compact', brow: 'bushy_expressive', nose: 'rounded_bulb', mouth: 'wide_warm_rest', ear: 'long_lobed', age: 'older_adult', mark: 'dimples',
  },
  {
    id: 'ff_75', label: 'Graceful Matriarch Diamond', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 103, foreheadHalfW: 66, templeHalfW: 71, cheekHalfW: 81, cheekY: 219, jawHalfW: 54, jawY: 267, chinHalfW: 21, chinY: 301, jawCornerSharpness: 0.44, chinFlatness: 0.18, eyeYOffset: 0, browGapOffset: 2, noseLengthScale: 1.08, noseWidthScale: 0.92, mouthYOffset: 2, mouthWidthScale: 0.98 },
    jaw: 'sculpted_mature', cheek: 'high_sculpted', eye: 'almond_classic', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thin_tapered', nose: 'straight_slender', mouth: 'gentle_closed_smile', ear: 'long_lobed', age: 'older_adult', mark: 'mole_cheek_r',
  },
  {
    id: 'ff_76', label: 'Lean Historian Elder', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 100, foreheadHalfW: 64, templeHalfW: 67, cheekHalfW: 69, cheekY: 229, jawHalfW: 54, jawY: 274, chinHalfW: 25, chinY: 307, jawCornerSharpness: 0.48, chinFlatness: 0.3, eyeYOffset: 2, browGapOffset: -1, noseLengthScale: 1.24, noseWidthScale: 0.9, mouthYOffset: 5, mouthWidthScale: 0.96 },
    jaw: 'long_slender', cheek: 'hollow_mature', eye: 'deep_set_focused', eyeSpacing: 'close', eyeScale: 'compact', brow: 'low_heavy', nose: 'hooked_character', mouth: 'thin_composed', ear: 'long_lobed', age: 'older_adult', mark: 'none',
  },
  {
    id: 'ff_77', label: 'Warm Grandmother Round-Mature', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 106, foreheadHalfW: 71, templeHalfW: 75, cheekHalfW: 84, cheekY: 228, jawHalfW: 71, jawY: 264, chinHalfW: 35, chinY: 295, jawCornerSharpness: 0.16, chinFlatness: 0.25, eyeYOffset: 0, browGapOffset: 1, noseLengthScale: 0.98, noseWidthScale: 1.14, mouthYOffset: 1, mouthWidthScale: 1.06 },
    jaw: 'round_soft', cheek: 'soft_rounded', eye: 'downturned_gentle', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'soft_mature', nose: 'broad_soft', mouth: 'gentle_closed_smile', ear: 'rounded_prominent', age: 'older_adult', mark: 'dimples',
  },
  {
    id: 'ff_78', label: 'Sharp-Eyed Critic Mature', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 102, foreheadHalfW: 70, templeHalfW: 73, cheekHalfW: 77, cheekY: 222, jawHalfW: 64, jawY: 269, chinHalfW: 32, chinY: 303, jawCornerSharpness: 0.64, chinFlatness: 0.45, eyeYOffset: 1, browGapOffset: -2, noseLengthScale: 1.14, noseWidthScale: 0.98, mouthYOffset: 3, mouthWidthScale: 1.0 },
    jaw: 'sculpted_mature', cheek: 'high_sculpted', eye: 'narrow_hooded', eyeSpacing: 'balanced', eyeScale: 'compact', brow: 'sharp_angled', nose: 'prominent_angular', mouth: 'soft_downturn_rest', ear: 'angled_neat', age: 'mature', mark: 'brow_notch',
  },
  {
    id: 'ff_79', label: 'Calm Tea-House Mature', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 104, foreheadHalfW: 70, templeHalfW: 74, cheekHalfW: 78, cheekY: 227, jawHalfW: 66, jawY: 268, chinHalfW: 34, chinY: 300, jawCornerSharpness: 0.4, chinFlatness: 0.38, eyeYOffset: 1, browGapOffset: 0, noseLengthScale: 1.06, noseWidthScale: 1.1, mouthYOffset: 2, mouthWidthScale: 1.06 },
    jaw: 'sculpted_mature', cheek: 'broad_warm', eye: 'heavy_lid_relaxed', eyeSpacing: 'wide', eyeScale: 'medium', brow: 'long_sweeping', nose: 'classic_teardrop', mouth: 'soft_mature_line', ear: 'long_lobed', age: 'mature', mark: 'none',
  },
  {
    id: 'ff_80', label: 'Sculpted Cheekbone Elder', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 102, foreheadHalfW: 67, templeHalfW: 71, cheekHalfW: 80, cheekY: 220, jawHalfW: 58, jawY: 270, chinHalfW: 26, chinY: 304, jawCornerSharpness: 0.52, chinFlatness: 0.28, eyeYOffset: 1, browGapOffset: 1, noseLengthScale: 1.18, noseWidthScale: 0.96, mouthYOffset: 3, mouthWidthScale: 1.02 },
    jaw: 'sculpted_mature', cheek: 'hollow_mature', eye: 'mature_kind', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thin_tapered', nose: 'aquiline_sculpted', mouth: 'neutral_relaxed', ear: 'long_lobed', age: 'older_adult', mark: 'mole_cheek_l',
  },
  {
    id: 'ff_81', label: 'Stout Wise Neighbour', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 105, foreheadHalfW: 66, templeHalfW: 71, cheekHalfW: 84, cheekY: 233, jawHalfW: 79, jawY: 268, chinHalfW: 45, chinY: 299, jawCornerSharpness: 0.42, chinFlatness: 0.48, eyeYOffset: 0, browGapOffset: -1, noseLengthScale: 1.04, noseWidthScale: 1.24, mouthYOffset: 2, mouthWidthScale: 1.14 },
    jaw: 'pear_full', cheek: 'broad_warm', eye: 'mature_kind', eyeSpacing: 'wide', eyeScale: 'compact', brow: 'bushy_expressive', nose: 'wide_flat_bridge', mouth: 'broad_defined_lips', ear: 'rounded_prominent', age: 'older_adult', mark: 'none',
  },
  {
    id: 'ff_82', label: 'Wry Retired Professor', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 101, foreheadHalfW: 71, templeHalfW: 74, cheekHalfW: 76, cheekY: 226, jawHalfW: 63, jawY: 271, chinHalfW: 31, chinY: 304, jawCornerSharpness: 0.5, chinFlatness: 0.36, eyeYOffset: 2, browGapOffset: 0, noseLengthScale: 1.16, noseWidthScale: 1.02, mouthYOffset: 4, mouthWidthScale: 1.08 },
    jaw: 'sculpted_mature', cheek: 'lean_flat', eye: 'deep_set_focused', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'bushy_expressive', nose: 'hooked_character', mouth: 'asym_wry_rest', ear: 'long_lobed', age: 'older_adult', mark: 'chin_cleft',
  },
  {
    id: 'ff_83', label: 'Gentle Slim Elder', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 102, foreheadHalfW: 64, templeHalfW: 68, cheekHalfW: 71, cheekY: 227, jawHalfW: 53, jawY: 271, chinHalfW: 22, chinY: 304, jawCornerSharpness: 0.32, chinFlatness: 0.2, eyeYOffset: 1, browGapOffset: 1, noseLengthScale: 1.15, noseWidthScale: 0.88, mouthYOffset: 4, mouthWidthScale: 0.94 },
    jaw: 'long_slender', cheek: 'hollow_mature', eye: 'downturned_gentle', eyeSpacing: 'close', eyeScale: 'medium', brow: 'soft_mature', nose: 'long_narrow', mouth: 'soft_mature_line', ear: 'long_lobed', age: 'older_adult', mark: 'under_eye_charm',
  },
  {
    id: 'ff_84', label: 'Poised Mature Square', family: 'mature_sculpted', legacyHeadShape: 'head_elder',
    geom: { crownY: 103, foreheadHalfW: 73, templeHalfW: 76, cheekHalfW: 80, cheekY: 225, jawHalfW: 73, jawY: 268, chinHalfW: 41, chinY: 301, jawCornerSharpness: 0.72, chinFlatness: 0.64, eyeYOffset: 1, browGapOffset: -1, noseLengthScale: 1.08, noseWidthScale: 1.08, mouthYOffset: 2, mouthWidthScale: 1.06 },
    jaw: 'square_strong', cheek: 'high_sculpted', eye: 'heavy_lid_relaxed', eyeSpacing: 'balanced', eyeScale: 'medium', brow: 'thick_straight', nose: 'broad_soft', mouth: 'neutral_relaxed', ear: 'classic_medium', age: 'mature', mark: 'none',
  },
];

export const FACE_FOUNDATIONS: readonly FaceFoundationSpec[] = [
  ...RAW_FOUNDATION_SEEDS,
  ...EXTENDED_36_FOUNDATION_SEEDS,
].map((seed, idx) => buildSpec(seed, idx));

export const FACE_FOUNDATION_BY_ID: ReadonlyMap<FaceFoundationId, FaceFoundationSpec> = new Map(
  FACE_FOUNDATIONS.map((f) => [f.id, f]),
);

export const FACE_FOUNDATION_IDS: readonly FaceFoundationId[] = FACE_FOUNDATIONS.map((f) => f.id);

export function getFaceFoundation(id: FaceFoundationId | string): FaceFoundationSpec {
  return FACE_FOUNDATION_BY_ID.get(id as FaceFoundationId) ?? FACE_FOUNDATIONS[0]!;
}

/**
 * Pure structural facial identity key that COMPLETELY IGNORES hairstyle, clothing,
 * accessories, glasses, headwear, facial hair, expression, and skin-tone palette.
 * Used to verify genuine facial distinctiveness across the 536+ customer population.
 */
export function computeFacialStructureKey(bp: FacialBlueprint): string {
  return [
    bp.foundationId,
    bp.jawContour,
    bp.cheekStructure,
    bp.eyeShape,
    bp.eyeSpacing,
    bp.eyeScale,
    bp.browDesign,
    bp.noseDesign,
    bp.mouthDesign,
    bp.earStyle,
    bp.agePresentation,
    bp.distinguishingMark,
    bp.asymmetryPreset ?? 'balanced_organic',
  ].join('|');
}

/**
 * Coarser perceptual-bucket key (foundation + eyeShape + noseDesign + mouthDesign + browDesign)
 * so no two customers on the same foundation look visually repetitive.
 */
export function computeFacialMajorFeaturesKey(bp: FacialBlueprint): string {
  return [
    bp.foundationId,
    bp.eyeShape,
    bp.noseDesign,
    bp.mouthDesign,
    bp.browDesign,
  ].join('|');
}

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Deterministically derives a coherent, anatomically rich FacialBlueprint from any
 * legacy ModularAppearanceConfig (e.g. from pre-Task 016.6 saves) without losing
 * the character's original head-shape vibe or elder presentation.
 */
export function deriveFacialBlueprintFromLegacy(
  appearance: ModularAppearanceConfig,
  seedHint = '',
): FacialBlueprint {
  const candidates = FACE_FOUNDATIONS.filter(
    (f) => f.legacyHeadShape === appearance.head,
  );
  const pool = candidates.length > 0 ? candidates : FACE_FOUNDATIONS;
  const seedKey = [
    seedHint,
    appearance.head,
    appearance.brows,
    appearance.facialDetail,
    appearance.body,
    appearance.hairFront,
    appearance.outfit,
  ].join('|');
  const h1 = fnv1aHash(seedKey);
  const h2 = fnv1aHash(`${seedKey}:sub`);
  const foundation = pool[h1 % pool.length]!;

  const eyeShape = foundation.compatibleEyes[h1 % foundation.compatibleEyes.length]!;
  const browDesign = foundation.compatibleBrows[(h1 >>> 4) % foundation.compatibleBrows.length]!;
  const noseDesign = foundation.compatibleNoses[(h1 >>> 8) % foundation.compatibleNoses.length]!;
  const mouthDesign = foundation.compatibleMouths[(h2) % foundation.compatibleMouths.length]!;
  const earStyle = foundation.compatibleEars[(h2 >>> 4) % foundation.compatibleEars.length]!;
  const cheekStructure = foundation.compatibleCheeks[(h2 >>> 8) % foundation.compatibleCheeks.length]!;
  const eyeSpacing = EYE_SPACING_IDS[(h2 >>> 12) % EYE_SPACING_IDS.length]!;
  const eyeScale = EYE_SCALE_IDS[(h2 >>> 14) % EYE_SCALE_IDS.length]!;

  const distinguishingMark: DistinguishingMarkId =
    appearance.facialDetail === 'detail_freckles'
      ? (h2 & 1) === 0
        ? 'freckles_bridge'
        : 'freckles_full'
      : appearance.facialDetail === 'detail_beauty_mark'
        ? (h2 & 1) === 0
          ? 'mole_cheek_r'
          : 'mole_lip'
        : appearance.facialDetail === 'detail_smile_lines'
          ? 'dimples'
          : foundation.defaultBlueprint.distinguishingMark;

  const asymmetryPreset = ASYMMETRY_PRESET_IDS[(h2 >>> 16) % ASYMMETRY_PRESET_IDS.length]!;

  return {
    foundationId: foundation.id,
    jawContour: foundation.defaultBlueprint.jawContour,
    cheekStructure,
    eyeShape,
    eyeSpacing,
    eyeScale,
    browDesign,
    noseDesign,
    mouthDesign,
    earStyle,
    agePresentation: foundation.defaultBlueprint.agePresentation,
    distinguishingMark,
    asymmetryPreset,
  };
}

/**
 * Resolves a guaranteed valid FacialBlueprint for any ModularAppearanceConfig.
 */
export function resolveFacialBlueprint(
  appearance: ModularAppearanceConfig,
  seedHint = '',
): FacialBlueprint {
  if (appearance.facialBlueprint && FACE_FOUNDATION_BY_ID.has(appearance.facialBlueprint.foundationId)) {
    return appearance.facialBlueprint;
  }
  return deriveFacialBlueprintFromLegacy(appearance, seedHint);
}
