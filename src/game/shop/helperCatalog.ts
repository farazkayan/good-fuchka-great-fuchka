import { ASSET_KEYS } from '../assets/assetManifest';
import { HELPER_UNLOCK_PRICES } from '../day/economyConfig';
import type {
  HelperDefinition,
  HelperId,
  KitchenEquipmentId,
  PlayableIngredientId,
} from './shopTypes';

/**
 * Task 015.5 — Individual Preparation Helpers Catalog.
 *
 * Inspired by focused, toggleable single-task preparation helpers:
 * - Each helper is purchased individually with earned Taka (৳).
 * - Once owned, each helper can be toggled ON or OFF freely in the After-Hours Shop.
 * - Helpers streamline repetitive manual taps while keeping the preparation counter
 *   spacious and keeping the player firmly in control of recipe accuracy.
 */
export const HELPER_CATALOG: readonly HelperDefinition[] = [
  {
    id: 'aloo_chola_helper',
    name: 'Aloo & Chola Helper',
    shortName: 'Filling Helper',
    shortDescription: 'Scoops spiced potato & chola into all cracked shells in one tap.',
    effectLabel: '1-tap full-plate Aloo & Chola filling',
    iconKey: ASSET_KEYS.PREP_BIN_ALOO_CHOLA,
    accentColor: 0xc97b32,
    cost: HELPER_UNLOCK_PRICES.aloo_chola_helper,
    associatedTool: 'aloo_chola',
    dishScope: 'shared',
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'shell_prep_helper',
    name: 'Shell Prep Helper',
    shortName: 'Shell Helper',
    shortDescription: 'Stages needed crispy shells & cracks whole shells on the plate together.',
    effectLabel: 'Order-matched shell staging & batch crack',
    iconKey: ASSET_KEYS.PREP_BIN_SHELLS,
    accentColor: 0xd48d3b,
    cost: HELPER_UNLOCK_PRICES.shell_prep_helper,
    associatedTool: 'shells',
    dishScope: 'shared',
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'onion_helper',
    name: 'Red Onion Helper',
    shortName: 'Onion Helper',
    shortDescription: 'Sprinkles diced red onion cleanly across all filled shells on tap.',
    effectLabel: '1-tap full-plate Red Onion garnish',
    iconKey: ASSET_KEYS.PREP_BIN_RED_ONION,
    accentColor: 0x9f4f6b,
    cost: HELPER_UNLOCK_PRICES.onion_helper,
    associatedTool: 'onion',
    dishScope: 'shared',
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'cilantro_helper',
    name: 'Cilantro Helper',
    shortName: 'Cilantro Helper',
    shortDescription: 'Scatters fresh dhoniapata cilantro across every filled shell on tap.',
    effectLabel: '1-tap full-plate Cilantro garnish',
    iconKey: ASSET_KEYS.PREP_BIN_CILANTRO,
    accentColor: 0x4f8a4b,
    cost: HELPER_UNLOCK_PRICES.cilantro_helper,
    associatedTool: 'cilantro',
    dishScope: 'shared',
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
  },
  {
    id: 'chili_helper',
    name: 'Green Chili Helper',
    shortName: 'Chili Helper',
    shortDescription: 'Applies 1× spice across filled shells per tap (tap again for 2× fiery).',
    effectLabel: '1-tap controlled Green Chili heat tier',
    iconKey: ASSET_KEYS.PREP_BIN_GREEN_CHILI,
    accentColor: 0xbd4233,
    cost: HELPER_UNLOCK_PRICES.chili_helper,
    associatedTool: 'chili',
    dishScope: 'shared',
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
  },
  {
    id: 'tok_pour_helper',
    name: 'Tok Pour Helper',
    shortName: 'Tok Helper',
    shortDescription: 'Adds crisp 1× Regular / 2× Extra quick-pour buttons beside the katori.',
    effectLabel: 'Controlled 1× / 2× Classic Tok pour',
    iconKey: ASSET_KEYS.PREP_BIN_TAMARIND_TOK,
    accentColor: 0x8b4c2b,
    cost: HELPER_UNLOCK_PRICES.tok_pour_helper,
    associatedTool: 'tamarind_tok',
    dishScope: 'classic_fuchka',
    unlockRequirement: {
      type: 'day',
      minDay: 4,
      label: 'Unlocks on Day 4',
    },
  },
  {
    id: 'boiled_egg_helper',
    name: 'Grated Egg Helper',
    shortName: 'Egg Helper',
    shortDescription: 'Grates boiled egg ribbons evenly across all filled shells on tap.',
    effectLabel: '1-tap full-plate Grated Egg topping',
    iconKey: ASSET_KEYS.SHOP_INGREDIENT_BOILED_EGG,
    accentColor: 0xd9a13b,
    cost: HELPER_UNLOCK_PRICES.boiled_egg_helper,
    associatedTool: 'boiled_egg',
    dishScope: 'classic_fuchka',
    unlockRequirement: {
      type: 'ingredient',
      requiresIngredient: 'boiled_egg',
      label: 'Unlock Boiled Egg first',
    },
  },
  {
    id: 'doi_application_helper',
    name: 'Sweet Doi Helper',
    shortName: 'Doi Helper',
    shortDescription: 'Adds clean 1× Regular / 2× Extra chilled doi coating controls on Doi platters.',
    effectLabel: 'Controlled 1× / 2× Sweet Doi coating',
    iconKey: ASSET_KEYS.SHOP_INGREDIENT_SWEET_DOI,
    accentColor: 0xc29356,
    cost: HELPER_UNLOCK_PRICES.doi_application_helper,
    associatedTool: 'sweet_yogurt',
    dishScope: 'doi_fuchka',
    unlockRequirement: {
      type: 'dish',
      requiresDish: 'doi_fuchka',
      label: 'Unlock Doi Fuchka first',
    },
  },
  {
    id: 'sev_bhujia_helper',
    name: 'Crunchy Sev Helper',
    shortName: 'Sev Helper',
    shortDescription: 'Scatters golden bhujia sev evenly across Doi Fuchka platters in one crisp finish.',
    effectLabel: 'Assisted crisp Crunchy Sev platter finish',
    iconKey: ASSET_KEYS.SHOP_INGREDIENT_SEV_BHUJIA,
    accentColor: 0xd1942e,
    cost: HELPER_UNLOCK_PRICES.sev_bhujia_helper,
    associatedTool: 'sev_bhujia',
    dishScope: 'doi_fuchka',
    unlockRequirement: {
      type: 'ingredient',
      requiresIngredient: 'sev_bhujia',
      label: 'Unlock Crunchy Sev first',
    },
  },
  {
    id: 'crisp_cucumber_helper',
    name: 'Cucumber Helper',
    shortName: 'Cucumber Helper',
    shortDescription: 'Arranges chilled diced cucumber evenly across Doi Fuchka platters on tap.',
    effectLabel: 'Assisted crisp Cucumber platter finish',
    iconKey: ASSET_KEYS.SHOP_INGREDIENT_CRISP_CUCUMBER,
    accentColor: 0x5c9b6b,
    cost: HELPER_UNLOCK_PRICES.crisp_cucumber_helper,
    associatedTool: 'crisp_cucumber',
    dishScope: 'doi_fuchka',
    unlockRequirement: {
      type: 'ingredient',
      requiresIngredient: 'crisp_cucumber',
      label: 'Unlock Crisp Cucumber first',
    },
  },
];

export const HELPER_CATALOG_BY_ID: Readonly<Record<HelperId, HelperDefinition>> =
  HELPER_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<HelperId, HelperDefinition>,
  );

export const HELPER_ID_BY_TOOL: Readonly<Partial<Record<PlayableIngredientId, HelperId>>> =
  HELPER_CATALOG.reduce(
    (acc, item) => {
      acc[item.associatedTool] = item.id;
      return acc;
    },
    {} as Partial<Record<PlayableIngredientId, HelperId>>,
  );

export function getHelperDefinition(id: HelperId): HelperDefinition {
  return HELPER_CATALOG_BY_ID[id];
}

export function getHelperIdForTool(toolId: PlayableIngredientId): HelperId | undefined {
  return HELPER_ID_BY_TOOL[toolId];
}

/**
 * Migrates legacy Task 015 physical kitchen equipment levels into equivalent
 * Task 015.5 preparation helpers so returning players keep their earned value.
 */
export function migrateLegacyEquipmentToHelpers(
  levels: Partial<Record<KitchenEquipmentId, number>> | undefined,
): HelperId[] {
  if (!levels) return [];
  const migrated = new Set<HelperId>();
  if ((levels.shell_staging_rack ?? 0) > 0) {
    migrated.add('shell_prep_helper');
  }
  if ((levels.filling_station ?? 0) > 0) {
    migrated.add('aloo_chola_helper');
  }
  if ((levels.tok_dispenser ?? 0) > 0) {
    migrated.add('tok_pour_helper');
  }
  if ((levels.doi_chiller ?? 0) > 0) {
    migrated.add('doi_application_helper');
  }
  if ((levels.garnish_board ?? 0) > 0) {
    migrated.add('onion_helper');
    migrated.add('cilantro_helper');
  }
  return Array.from(migrated);
}
