import { ASSET_KEYS } from '../assets/assetManifest';
import {
  applyGarnishToSlot,
  applyPlatterTopping,
  applySweetDoi,
  applyTamarindChutney,
  applyTokAddition,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
  type PlateState,
} from './prepState';
import { FUCHKA_RECIPE_BY_ID, type FuchkaRecipeId } from './recipeCatalog';

export interface RecipeBookIngredientSlot {
  readonly id: string;
  readonly label: string;
  readonly textureKey: string;
}

export interface RecipeBookBaseCheck {
  readonly label: string;
  readonly checked: boolean;
}

export interface RecipeBookDetailSpec {
  readonly baseChecks: readonly RecipeBookBaseCheck[];
  readonly ingredientSlots: readonly RecipeBookIngredientSlot[];
}

const CLASSIC_BASE_CHECKS: readonly RecipeBookBaseCheck[] = [
  { label: 'Aloo-Chola', checked: true },
  { label: 'Tamarind Tok', checked: true },
];

const DOI_BASE_CHECKS: readonly RecipeBookBaseCheck[] = [
  { label: 'Aloo-Chola', checked: true },
  { label: 'Sweet Doi', checked: true },
];

/**
 * Builds a complete, accurate PlateState representing a finished showcase plate/platter
 * for a given recipe ID so RecipeBookOverlay can render authentic top-down previews
 * using FuchkaPlateView.
 */
export function buildPreviewPlateForRecipe(recipeId: FuchkaRecipeId): PlateState {
  const recipe = FUCHKA_RECIPE_BY_ID[recipeId];
  const isDoi = recipe.dish === 'doi_fuchka';

  let plate = placeServingPlate(createEmptyPlateState(), recipe.dish).state;
  for (let i = 0; i < 6; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
  }

  if (isDoi) {
    plate = applySweetDoi(plate).state;
    plate = applyTamarindChutney(plate).state;
    plate = applyPlatterTopping(plate, 'onion').state;
    plate = applyPlatterTopping(plate, 'cilantro').state;
    if (recipeId === 'crunchy_doi_fuchka') {
      plate = applyPlatterTopping(plate, 'sev_bhujia').state;
    } else if (recipeId === 'cucumber_doi_fuchka') {
      plate = applyPlatterTopping(plate, 'crisp_cucumber').state;
    } else if (recipeId === 'spicy_doi_fuchka') {
      plate = applyPlatterTopping(plate, 'chili').state;
      plate = applyPlatterTopping(plate, 'chili').state;
    } else {
      plate = applyPlatterTopping(plate, 'chili').state;
    }
    return plate;
  }

  // Classic Fuchka family
  for (let i = 0; i < 6; i += 1) {
    plate = applyGarnishToSlot(plate, i, 'onion').state;
    plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    plate = applyGarnishToSlot(plate, i, 'chili').state;

    if (recipeId === 'aloo_egg_fuchka') {
      plate = applyGarnishToSlot(plate, i, 'boiled_egg').state;
    } else if (recipeId === 'shorisha_fuchka') {
      plate = applyGarnishToSlot(plate, i, 'mustard_oil').state;
    } else if (recipeId === 'naga_jhal_fuchka') {
      plate = applyGarnishToSlot(plate, i, 'naga_chili').state;
    }
  }

  plate = pourTamarindTok(plate).state;

  if (recipeId === 'lebu_tok_fuchka') {
    plate = applyTokAddition(plate, 'lime').state;
  } else if (recipeId === 'pudina_tok_fuchka') {
    plate = applyTokAddition(plate, 'fresh_mint').state;
  } else if (recipeId === 'mishti_tok_fuchka') {
    plate = applyTokAddition(plate, 'khejur_gur').state;
  }

  return plate;
}

/**
 * Returns the structured GPGP-style right-page base checkmarks (2 items) and
 * circular ingredient medallion slots (up to 8 slots) for each curated recipe.
 */
export function getRecipeBookDetailSpec(
  recipeId: FuchkaRecipeId,
): RecipeBookDetailSpec {
  const onion: RecipeBookIngredientSlot = {
    id: 'onion',
    label: 'Onion',
    textureKey: ASSET_KEYS.PREP_GARNISH_ONION,
  };
  const cilantro: RecipeBookIngredientSlot = {
    id: 'cilantro',
    label: 'Cilantro',
    textureKey: ASSET_KEYS.PREP_GARNISH_CILANTRO,
  };
  const chili: RecipeBookIngredientSlot = {
    id: 'chili',
    label: 'Chili',
    textureKey: ASSET_KEYS.PREP_GARNISH_CHILI,
  };
  const chutney: RecipeBookIngredientSlot = {
    id: 'tamarind_chutney',
    label: 'Chutney',
    textureKey: ASSET_KEYS.SHOP_INGREDIENT_TAMARIND_CHUTNEY,
  };

  switch (recipeId) {
    case 'classic_fuchka':
      return {
        baseChecks: CLASSIC_BASE_CHECKS,
        ingredientSlots: [onion, cilantro, chili],
      };
    case 'aloo_egg_fuchka':
      return {
        baseChecks: CLASSIC_BASE_CHECKS,
        ingredientSlots: [
          onion,
          cilantro,
          chili,
          {
            id: 'boiled_egg',
            label: 'Grated Egg',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_BOILED_EGG,
          },
        ],
      };
    case 'shorisha_fuchka':
      return {
        baseChecks: CLASSIC_BASE_CHECKS,
        ingredientSlots: [
          onion,
          cilantro,
          chili,
          {
            id: 'mustard_oil',
            label: 'Mustard Oil',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_MUSTARD_OIL,
          },
        ],
      };
    case 'lebu_tok_fuchka':
      return {
        baseChecks: CLASSIC_BASE_CHECKS,
        ingredientSlots: [
          onion,
          cilantro,
          chili,
          {
            id: 'lime',
            label: 'Fresh Lime',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_FRESH_LIME,
          },
        ],
      };
    case 'pudina_tok_fuchka':
      return {
        baseChecks: CLASSIC_BASE_CHECKS,
        ingredientSlots: [
          onion,
          cilantro,
          chili,
          {
            id: 'fresh_mint',
            label: 'Fresh Mint',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_FRESH_MINT,
          },
        ],
      };
    case 'mishti_tok_fuchka':
      return {
        baseChecks: CLASSIC_BASE_CHECKS,
        ingredientSlots: [
          onion,
          cilantro,
          chili,
          {
            id: 'khejur_gur',
            label: 'Khejur Gur',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_KHEJUR_GUR,
          },
        ],
      };
    case 'naga_jhal_fuchka':
      return {
        baseChecks: CLASSIC_BASE_CHECKS,
        ingredientSlots: [
          onion,
          cilantro,
          chili,
          {
            id: 'naga_chili',
            label: 'Naga Chili',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_NAGA_CHILI,
          },
        ],
      };
    case 'classic_doi_fuchka':
      return {
        baseChecks: DOI_BASE_CHECKS,
        ingredientSlots: [chutney, onion, cilantro, chili],
      };
    case 'crunchy_doi_fuchka':
      return {
        baseChecks: DOI_BASE_CHECKS,
        ingredientSlots: [
          chutney,
          onion,
          cilantro,
          {
            id: 'sev_bhujia',
            label: 'Crunchy Sev',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_SEV_BHUJIA,
          },
        ],
      };
    case 'cucumber_doi_fuchka':
      return {
        baseChecks: DOI_BASE_CHECKS,
        ingredientSlots: [
          chutney,
          onion,
          cilantro,
          {
            id: 'crisp_cucumber',
            label: 'Cucumber',
            textureKey: ASSET_KEYS.SHOP_INGREDIENT_CRISP_CUCUMBER,
          },
        ],
      };
    case 'spicy_doi_fuchka':
      return {
        baseChecks: DOI_BASE_CHECKS,
        ingredientSlots: [chutney, onion, cilantro, chili, chili],
      };
  }
}
