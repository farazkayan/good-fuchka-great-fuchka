import type { FlavourProfile, PlayableIngredientId } from '../shop/shopTypes';
import type { PlateState } from './prepState';
import type { FuchkaOrderSpec } from './recipes';

export type FuchkaRecipeId =
  | 'classic_fuchka'
  | 'aloo_egg_fuchka'
  | 'shorisha_fuchka'
  | 'lebu_tok_fuchka'
  | 'pudina_tok_fuchka'
  | 'mishti_tok_fuchka'
  | 'naga_jhal_fuchka';

export interface FuchkaRecipeDefinition {
  readonly id: FuchkaRecipeId;
  readonly name: string;
  readonly bengaliSubtitle: string;
  readonly description: string;
  readonly requiredIngredients: readonly PlayableIngredientId[];
  readonly keyIngredient: PlayableIngredientId | null;
  readonly menuBonus: number;
  readonly accentColor: number;
  readonly flavourProfile: FlavourProfile;
  readonly flavourTags: readonly string[];
  readonly prepSummary: string;
}

export const FUCHKA_RECIPE_CATALOG: readonly FuchkaRecipeDefinition[] = [
  {
    id: 'classic_fuchka',
    name: 'Classic Fuchka',
    bengaliSubtitle: 'Dhaka Street Original',
    description:
      'Crisp semolina shells stuffed with spiced aloo-chola, onion, cilantro, chili, and tangy tamarind tok.',
    requiredIngredients: ['shells', 'aloo_chola', 'tamarind_tok'],
    keyIngredient: null,
    menuBonus: 0,
    accentColor: 0xd99646,
    flavourProfile: { heat: 2, tang: 3, freshness: 2, sweetness: 1, richness: 2 },
    flavourTags: ['Tangy', 'Crisp', 'Classic'],
    prepSummary: 'Shells + Aloo-Chola + Garnishes + Tamarind Tok',
  },
  {
    id: 'aloo_egg_fuchka',
    name: 'Aloo-Egg Fuchka',
    bengaliSubtitle: 'Dim Fuchka Special',
    description:
      'Hearty Dhaka evening favourite crowned with a fluffy cloud of freshly grated boiled egg.',
    requiredIngredients: ['shells', 'aloo_chola', 'tamarind_tok', 'boiled_egg'],
    keyIngredient: 'boiled_egg',
    menuBonus: 1.8,
    accentColor: 0xe3ba54,
    flavourProfile: { heat: 2, tang: 3, freshness: 2, sweetness: 1, richness: 5 },
    flavourTags: ['Rich', 'Hearty', 'Savory'],
    prepSummary: 'Classic plate + Grated Boiled Egg on every shell',
  },
  {
    id: 'shorisha_fuchka',
    name: 'Shorisha Fuchka',
    bengaliSubtitle: 'Mustard-Oil Aromatic',
    description:
      'Finished with a golden drizzle of raw Bengali mustard oil for a nose-tingling, old-town kick.',
    requiredIngredients: ['shells', 'aloo_chola', 'tamarind_tok', 'mustard_oil'],
    keyIngredient: 'mustard_oil',
    menuBonus: 1.5,
    accentColor: 0xd99422,
    flavourProfile: { heat: 3, tang: 3, freshness: 1, sweetness: 0, richness: 5 },
    flavourTags: ['Pungent', 'Rich', 'Aromatic'],
    prepSummary: 'Classic plate + Raw Mustard Oil drizzle on every shell',
  },
  {
    id: 'lebu_tok_fuchka',
    name: 'Lebu Tok Fuchka',
    bengaliSubtitle: 'Citrus-Squeezed Tok',
    description:
      'Tamarind tok brightened with freshly squeezed Bengali lebu lime for electric summer zing.',
    requiredIngredients: ['shells', 'aloo_chola', 'tamarind_tok', 'lime'],
    keyIngredient: 'lime',
    menuBonus: 1.4,
    accentColor: 0x6ea842,
    flavourProfile: { heat: 2, tang: 5, freshness: 4, sweetness: 0, richness: 1 },
    flavourTags: ['Zesty', 'Extra Tangy', 'Fresh'],
    prepSummary: 'Pour Tamarind Tok, then squeeze Fresh Lime into katori',
  },
  {
    id: 'pudina_tok_fuchka',
    name: 'Pudina Tok Fuchka',
    bengaliSubtitle: 'Cooling Mint Tok',
    description:
      'Emerald pudina mint steeped straight into the tok cup for a crisp, garden-fresh finish.',
    requiredIngredients: ['shells', 'aloo_chola', 'tamarind_tok', 'fresh_mint'],
    keyIngredient: 'fresh_mint',
    menuBonus: 1.5,
    accentColor: 0x3b9b68,
    flavourProfile: { heat: 1, tang: 3, freshness: 5, sweetness: 1, richness: 1 },
    flavourTags: ['Fresh', 'Herbal', 'Cooling'],
    prepSummary: 'Pour Tamarind Tok, then steep Fresh Mint into katori',
  },
  {
    id: 'mishti_tok_fuchka',
    name: 'Mishti-Tok Fuchka',
    bengaliSubtitle: 'Khejur Gur Sweet-Tangy',
    description:
      'Velvety winter date molasses swirled into sour tamarind tok for a sweet-and-tangy balance.',
    requiredIngredients: ['shells', 'aloo_chola', 'tamarind_tok', 'khejur_gur'],
    keyIngredient: 'khejur_gur',
    menuBonus: 1.75,
    accentColor: 0x8f4620,
    flavourProfile: { heat: 1, tang: 3, freshness: 1, sweetness: 5, richness: 3 },
    flavourTags: ['Sweet-Tangy', 'Velvety', 'Warm'],
    prepSummary: 'Pour Tamarind Tok, then swirl Khejur Gur into katori',
  },
  {
    id: 'naga_jhal_fuchka',
    name: 'Naga Jhal Fuchka',
    bengaliSubtitle: 'Sylheti Fire Challenge',
    description:
      'Kissed with fragrant, searing Sylheti Naga chili — reserved for Maple Row’s bravest spice lovers.',
    requiredIngredients: ['shells', 'aloo_chola', 'tamarind_tok', 'naga_chili'],
    keyIngredient: 'naga_chili',
    menuBonus: 2.25,
    accentColor: 0xc93b32,
    flavourProfile: { heat: 5, tang: 3, freshness: 1, sweetness: 0, richness: 2 },
    flavourTags: ['Fiery', 'Sylheti Heat', 'Bold'],
    prepSummary: 'Classic plate + Sylheti Naga Chili on every shell',
  },
];

export const FUCHKA_RECIPE_BY_ID: Readonly<
  Record<FuchkaRecipeId, FuchkaRecipeDefinition>
> = FUCHKA_RECIPE_CATALOG.reduce(
  (acc, recipe) => {
    acc[recipe.id] = recipe;
    return acc;
  },
  {} as Record<FuchkaRecipeId, FuchkaRecipeDefinition>,
);

export function isRecipeUnlocked(
  recipeId: FuchkaRecipeId,
  unlockedIngredients: readonly PlayableIngredientId[],
): boolean {
  const recipe = FUCHKA_RECIPE_BY_ID[recipeId];
  if (!recipe) return false;
  return recipe.requiredIngredients.every((ing) => unlockedIngredients.includes(ing));
}

export function getUnlockedRecipes(
  unlockedIngredients: readonly PlayableIngredientId[],
): readonly FuchkaRecipeDefinition[] {
  return FUCHKA_RECIPE_CATALOG.filter((recipe) =>
    isRecipeUnlocked(recipe.id, unlockedIngredients),
  );
}

/**
 * Resolves the curated recipe identity for a customer order spec.
 * Gives priority to signature specialty recipes when their hallmark ingredient is requested.
 */
export function resolveRecipeForOrderSpec(spec: FuchkaOrderSpec): FuchkaRecipeDefinition {
  if (spec.recipeId && FUCHKA_RECIPE_BY_ID[spec.recipeId]) {
    return FUCHKA_RECIPE_BY_ID[spec.recipeId];
  }
  if (spec.includeNagaChili) return FUCHKA_RECIPE_BY_ID.naga_jhal_fuchka;
  if (spec.includeEgg) return FUCHKA_RECIPE_BY_ID.aloo_egg_fuchka;
  if (spec.includeMustardOil) return FUCHKA_RECIPE_BY_ID.shorisha_fuchka;
  if (spec.includeKhejurGur) return FUCHKA_RECIPE_BY_ID.mishti_tok_fuchka;
  if (spec.includeMint) return FUCHKA_RECIPE_BY_ID.pudina_tok_fuchka;
  if (spec.includeLime) return FUCHKA_RECIPE_BY_ID.lebu_tok_fuchka;
  return FUCHKA_RECIPE_BY_ID.classic_fuchka;
}

function clampAxis(value: number): number {
  return Math.max(0, Math.min(5, Math.round(value)));
}

/**
 * Computes the live 5-axis culinary flavour profile of an assembled plate
 * based on actual ingredients applied to its filled shells and tok katori.
 */
export function computePlateFlavourProfile(plate: PlateState): FlavourProfile {
  const filled = plate.slots.filter((slot) => slot.stage === 'filled');
  const count = filled.length;

  let heat = 0;
  let tang = 0;
  let freshness = 0;
  let sweetness = 0;
  let richness = 0;

  if (count > 0) {
    richness += 1;
    const avgChili = filled.reduce((s, slot) => s + slot.chiliLevel, 0) / count;
    heat += avgChili * 1.5;

    const onionRatio = filled.filter((s) => s.hasOnion).length / count;
    const cilantroRatio = filled.filter((s) => s.hasCilantro).length / count;
    const bhajaRatio = filled.filter((s) => s.hasBhajaMasala).length / count;
    const blackSaltRatio = filled.filter((s) => s.hasBlackSalt).length / count;
    const eggRatio = filled.filter((s) => s.hasEgg).length / count;
    const mustardRatio = filled.filter((s) => s.hasMustardOil).length / count;
    const nagaRatio = filled.filter((s) => s.hasNagaChili).length / count;

    freshness += onionRatio * 0.8 + cilantroRatio * 1.8;
    richness += bhajaRatio * 1.5 + blackSaltRatio * 0.8 + eggRatio * 2.5 + mustardRatio * 2.2;
    tang += blackSaltRatio * 0.9;
    heat += mustardRatio * 0.9 + nagaRatio * 3.5;
  }

  if (plate.tokLevel >= 1) {
    tang += plate.tokLevel >= 2 ? 3.8 : 2.5;
    sweetness += 0.8;
    freshness += 0.6;
  }

  if (plate.tokAdditions?.hasLime) {
    tang += 1.6;
    freshness += 1.8;
  }
  if (plate.tokAdditions?.hasMint) {
    freshness += 2.6;
    tang += 0.4;
  }
  if (plate.tokAdditions?.hasKhejurGur) {
    sweetness += 3.6;
    richness += 1.0;
  }

  return {
    heat: clampAxis(heat),
    tang: clampAxis(tang),
    freshness: clampAxis(freshness),
    sweetness: clampAxis(sweetness),
    richness: clampAxis(richness),
  };
}

export function getDominantFlavourTags(profile: FlavourProfile): readonly string[] {
  const tags: string[] = [];
  if (profile.heat >= 4) tags.push('Fiery');
  else if (profile.heat >= 2) tags.push('Spicy');
  if (profile.tang >= 4) tags.push('Extra Tangy');
  else if (profile.tang >= 2) tags.push('Tangy');
  if (profile.freshness >= 4) tags.push('Fresh');
  if (profile.sweetness >= 3) tags.push('Sweet-Tangy');
  if (profile.richness >= 4) tags.push('Rich');
  return tags.length > 0 ? tags.slice(0, 3) : ['Balanced'];
}
