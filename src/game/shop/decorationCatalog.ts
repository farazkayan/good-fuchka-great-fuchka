import { ASSET_KEYS } from '../assets/assetManifest';
import { DECORATION_PRICES } from '../day/economyConfig';
import type {
  DecorationCategory,
  DecorationCollectionId,
  DecorationDefinition,
  DecorationId,
} from './shopTypes';

export const DECORATION_CATEGORIES: readonly {
  readonly id: DecorationCategory;
  readonly label: string;
}[] = [
  { id: 'interior', label: 'Interior' },
  { id: 'counter', label: 'Counter' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'exterior', label: 'Exterior' },
  { id: 'tabletop', label: 'Tabletop' },
];

export const DECORATION_COLLECTIONS: Readonly<
  Record<
    DecorationCollectionId,
    {
      readonly id: DecorationCollectionId;
      readonly name: string;
      readonly shortLabel: string;
      readonly accentColor: number;
    }
  >
> = {
  maple_row_modern: {
    id: 'maple_row_modern',
    name: 'Maple Row Modern',
    shortLabel: 'Maple Row',
    accentColor: 0x2a6c4f,
  },
  dhaka_heritage: {
    id: 'dhaka_heritage',
    name: 'Dhaka Heritage',
    shortLabel: 'Dhaka Heritage',
    accentColor: 0xc9643b,
  },
  after_rain: {
    id: 'after_rain',
    name: 'After Rain',
    shortLabel: 'After Rain',
    accentColor: 0x547082,
  },
};

/**
 * 24 curated restaurant decorations (5 free defaults + 19 purchasable items)
 * organized across 5 live-rendered restaurant slots and 3 visual collections.
 * Strictly cosmetic: equipping decorations visually transforms the restaurant without fake stat bonuses.
 */
export const DECORATION_CATALOG: readonly DecorationDefinition[] = [
  // =========================================================================
  // INTERIOR (Walls & Dining Backdrop — 5 items)
  // =========================================================================
  {
    id: 'interior_default',
    name: 'Warm Cream Plaster',
    description: 'Clean sunlit neighborhood bistro walls as opened on Day 1.',
    category: 'interior',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.interior_default,
    previewKey: ASSET_KEYS.SHOP_DECO_INTERIOR_PLASTER,
    accentColor: 0xeadac4,
    isDefault: true,
  },
  {
    id: 'interior_rickshaw_frame',
    name: 'Dhaka Rickshaw Art Frame',
    description: 'Hand-painted turquoise & marigold rickshaw artwork on the dining wall.',
    category: 'interior',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.interior_rickshaw_frame,
    previewKey: ASSET_KEYS.SHOP_DECO_RICKSHAW_FRAME,
    accentColor: 0x3b9aa3,
    isDefault: false,
  },
  {
    id: 'interior_marigold_garland',
    name: 'Festive Marigold Toran',
    description: 'Fresh orange marigold & mango-leaf garland draped across the dining beams.',
    category: 'interior',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.interior_marigold_garland,
    previewKey: ASSET_KEYS.SHOP_DECO_MARIGOLD_GARLAND,
    accentColor: 0xef8d2d,
    isDefault: false,
  },
  {
    id: 'interior_forest_tile',
    name: 'Deep Forest Green Tile',
    description: 'Contemporary emerald tile wainscot & walnut rail framing the dining wall.',
    category: 'interior',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.interior_forest_tile,
    previewKey: ASSET_KEYS.SHOP_DECO_FOREST_TILE,
    accentColor: 0x1e5c42,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'interior_botanical_print',
    name: 'After Rain Botanical Triptych',
    description: 'Calm framed sage-and-slate botanical studies brightening the dining room.',
    category: 'interior',
    collection: 'after_rain',
    cost: DECORATION_PRICES.interior_botanical_print,
    previewKey: ASSET_KEYS.SHOP_DECO_BOTANICAL_PRINT,
    accentColor: 0x5d7a72,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
  },

  // =========================================================================
  // COUNTER (Front Counter & Accessories — 5 items)
  // =========================================================================
  {
    id: 'counter_default',
    name: 'Classic Glass Tip Jar',
    description: 'Simple clear mason jar resting on the front serving counter.',
    category: 'counter',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.counter_default,
    previewKey: ASSET_KEYS.COUNTER_TIP_JAR,
    accentColor: 0xc2b29c,
    isDefault: true,
  },
  {
    id: 'counter_brass_tip_jar',
    name: 'Heritage Brass Tip Pot',
    description: 'Hand-hammered antique Bengali brass kalash tip pot on your counter.',
    category: 'counter',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.counter_brass_tip_jar,
    previewKey: ASSET_KEYS.SHOP_DECO_BRASS_TIP_JAR,
    accentColor: 0xd19a3a,
    isDefault: false,
  },
  {
    id: 'counter_jamdani_runner',
    name: 'Crimson Jamdani Runner',
    description: 'Woven Dhaka Jamdani geometric textile runner draped along the counter.',
    category: 'counter',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.counter_jamdani_runner,
    previewKey: ASSET_KEYS.SHOP_DECO_JAMDANI_RUNNER,
    accentColor: 0xb64342,
    isDefault: false,
  },
  {
    id: 'counter_forest_runner',
    name: 'Forest Green Counter Trim',
    description: 'Tailored deep forest-green linen runner with warm brass piping.',
    category: 'counter',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.counter_forest_runner,
    previewKey: ASSET_KEYS.SHOP_DECO_FOREST_RUNNER,
    accentColor: 0x1e5c42,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'counter_slate_runner',
    name: 'Monsoon Slate Counter Mat',
    description: 'Calm slate-blue & sage woven counter runner inspired by Dhaka rain.',
    category: 'counter',
    collection: 'after_rain',
    cost: DECORATION_PRICES.counter_slate_runner,
    previewKey: ASSET_KEYS.SHOP_DECO_SLATE_RUNNER,
    accentColor: 0x4a6072,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
  },

  // =========================================================================
  // KITCHEN (Prep Bench & Vessels — 5 items)
  // =========================================================================
  {
    id: 'kitchen_default',
    name: 'Oak Prep Bench',
    description: 'Standard clean butcher-block fuchka preparation counter.',
    category: 'kitchen',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.kitchen_default,
    previewKey: ASSET_KEYS.SHOP_DECO_OAK_PREP_BENCH,
    accentColor: 0xc99c6e,
    isDefault: true,
  },
  {
    id: 'kitchen_terracotta_mat',
    name: 'Terracotta Craft Mat',
    description: 'Hand-stitched terracotta & cream assembly mat framing the prep plate.',
    category: 'kitchen',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.kitchen_terracotta_mat,
    previewKey: ASSET_KEYS.SHOP_DECO_TERRACOTTA_MAT,
    accentColor: 0xc96548,
    isDefault: false,
  },
  {
    id: 'kitchen_brass_tok_pot',
    name: 'Heirloom Brass Tok Trim',
    description: 'Gleaming engraved brass rim & warm glow around your Tamarind Tok pot.',
    category: 'kitchen',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.kitchen_brass_tok_pot,
    previewKey: ASSET_KEYS.SHOP_DECO_BRASS_TOK_POT,
    accentColor: 0xd9a138,
    isDefault: false,
  },
  {
    id: 'kitchen_forest_mat',
    name: 'Forest Green Prep Station',
    description: 'Crisp forest-green & brass-stitched assembly mat for a modern kitchen.',
    category: 'kitchen',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.kitchen_forest_mat,
    previewKey: ASSET_KEYS.SHOP_DECO_FOREST_MAT,
    accentColor: 0x1e5c42,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'kitchen_slate_mat',
    name: 'After Rain Slate Prep Mat',
    description: 'Muted slate & cream stitched prep mat for a serene evening kitchen.',
    category: 'kitchen',
    collection: 'after_rain',
    cost: DECORATION_PRICES.kitchen_slate_mat,
    previewKey: ASSET_KEYS.SHOP_DECO_SLATE_MAT,
    accentColor: 0x4a6072,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
  },

  // =========================================================================
  // EXTERIOR (Storefront Window, Signage & Lighting — 4 items)
  // =========================================================================
  {
    id: 'exterior_default',
    name: 'Clear Archway Glass',
    description: 'Unadorned sunlit storefront glass looking out to the neighborhood street.',
    category: 'exterior',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.exterior_default,
    previewKey: ASSET_KEYS.SHOP_DECO_EXTERIOR_ARCHWAY,
    accentColor: 0xa9c9d4,
    isDefault: true,
  },
  {
    id: 'exterior_warm_lanterns',
    name: 'Bengal Street Lanterns',
    description: 'Trio of coral, marigold & cream festive hanging lanterns in the storefront window.',
    category: 'exterior',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.exterior_warm_lanterns,
    previewKey: ASSET_KEYS.SHOP_DECO_WARM_LANTERNS,
    accentColor: 0xe36b54,
    isDefault: false,
  },
  {
    id: 'exterior_brass_globes',
    name: 'Brass Globe Window Lights',
    description: 'Warm opal glass & antique brass globe pendants suspended in the archway.',
    category: 'exterior',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.exterior_brass_globes,
    previewKey: ASSET_KEYS.SHOP_DECO_BRASS_GLOBES,
    accentColor: 0xe5a638,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'exterior_rain_planters',
    name: 'After Rain Window Planters',
    description: 'Trailing sage window boxes & soft rain-washed amber storefront glow.',
    category: 'exterior',
    collection: 'after_rain',
    cost: DECORATION_PRICES.exterior_rain_planters,
    previewKey: ASSET_KEYS.SHOP_DECO_RAIN_PLANTERS,
    accentColor: 0x567a69,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
  },

  // =========================================================================
  // TABLETOP (Serving Plates & Cafe Tables — 5 items)
  // =========================================================================
  {
    id: 'tabletop_default',
    name: 'Classic Ceramic Plate',
    description: 'Everyday speckled cream ceramic serving plates and cozy bare tables.',
    category: 'tabletop',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.tabletop_default,
    previewKey: ASSET_KEYS.PREP_PLATE_BASE,
    accentColor: 0xe6d7c1,
    isDefault: true,
  },
  {
    id: 'tabletop_flower_vase',
    name: 'Marigold Table Vases',
    description: 'Fresh terracotta marigold bud vases brightening every cafe table.',
    category: 'tabletop',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.tabletop_flower_vase,
    previewKey: ASSET_KEYS.SHOP_DECO_MARIGOLD_VASE,
    accentColor: 0xea8b34,
    isDefault: false,
  },
  {
    id: 'tabletop_brass_thali',
    name: 'Engraved Brass Thali Rim',
    description: 'Serves every fuchka order on an ornate gleaming Bengali brass-rimmed thali.',
    category: 'tabletop',
    collection: 'dhaka_heritage',
    cost: DECORATION_PRICES.tabletop_brass_thali,
    previewKey: ASSET_KEYS.SHOP_DECO_BRASS_THALI,
    accentColor: 0xd69d3b,
    isDefault: false,
  },
  {
    id: 'tabletop_potted_herbs',
    name: 'Sage Table Planters',
    description: 'Small cream ceramic potted plants bringing fresh greenery to every table.',
    category: 'tabletop',
    collection: 'maple_row_modern',
    cost: DECORATION_PRICES.tabletop_potted_herbs,
    previewKey: ASSET_KEYS.SHOP_DECO_POTTED_HERBS,
    accentColor: 0x4b8759,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 2,
      label: 'Unlocks on Day 2',
    },
  },
  {
    id: 'tabletop_table_candles',
    name: 'Amber Glass Table Candles',
    description: 'Warm flickering amber glass votive candles glowing softly on each table.',
    category: 'tabletop',
    collection: 'after_rain',
    cost: DECORATION_PRICES.tabletop_table_candles,
    previewKey: ASSET_KEYS.SHOP_DECO_TABLE_CANDLES,
    accentColor: 0xe89a3c,
    isDefault: false,
    unlockRequirement: {
      type: 'day',
      minDay: 3,
      label: 'Unlocks on Day 3',
    },
  },
];

export const DECORATION_CATALOG_BY_ID: Readonly<
  Record<DecorationId, DecorationDefinition>
> = DECORATION_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DecorationId, DecorationDefinition>,
);

export function createInitialOwnedDecorations(): DecorationId[] {
  return DECORATION_CATALOG.filter((d) => d.isDefault).map((d) => d.id);
}

export function createInitialEquippedDecorations(): Record<
  DecorationCategory,
  DecorationId
> {
  return {
    interior: 'interior_default',
    counter: 'counter_default',
    kitchen: 'kitchen_default',
    exterior: 'exterior_default',
    tabletop: 'tabletop_default',
  };
}

export function getDecorationsByCategory(
  category: DecorationCategory,
): readonly DecorationDefinition[] {
  return DECORATION_CATALOG.filter((d) => d.category === category);
}

export function getDecorationsByCollection(
  collection: DecorationCollectionId,
): readonly DecorationDefinition[] {
  return DECORATION_CATALOG.filter((d) => d.collection === collection);
}
