import { ASSET_KEYS } from '../assets/assetManifest';
import type {
  DecorationCategory,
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

export const DECORATION_CATALOG: readonly DecorationDefinition[] = [
  // Interior
  {
    id: 'interior_default',
    name: 'Warm Cream Plaster',
    description: 'Clean sunlit neighborhood bistro walls as opened on Day 1.',
    category: 'interior',
    cost: 0,
    previewKey: null,
    accentColor: 0xeadac4,
    isDefault: true,
  },
  {
    id: 'interior_rickshaw_frame',
    name: 'Dhaka Rickshaw Art Frame',
    description: 'Hand-painted turquoise & marigold rickshaw artwork on the dining wall.',
    category: 'interior',
    cost: 14,
    previewKey: ASSET_KEYS.SHOP_DECO_RICKSHAW_FRAME,
    accentColor: 0x3b9aa3,
    isDefault: false,
  },
  {
    id: 'interior_marigold_garland',
    name: 'Festive Marigold Toran',
    description: 'Fresh orange marigold & mango-leaf garland draped across the dining beams.',
    category: 'interior',
    cost: 18,
    previewKey: ASSET_KEYS.SHOP_DECO_MARIGOLD_GARLAND,
    accentColor: 0xef8d2d,
    isDefault: false,
  },

  // Counter
  {
    id: 'counter_default',
    name: 'Classic Glass Tip Jar',
    description: 'Simple clear mason jar resting on the front serving counter.',
    category: 'counter',
    cost: 0,
    previewKey: ASSET_KEYS.COUNTER_TIP_JAR,
    accentColor: 0xc2b29c,
    isDefault: true,
  },
  {
    id: 'counter_brass_tip_jar',
    name: 'Heritage Brass Tip Pot',
    description: 'Hand-hammered antique Bengali brass kalash tip pot on your counter.',
    category: 'counter',
    cost: 12,
    previewKey: ASSET_KEYS.SHOP_DECO_BRASS_TIP_JAR,
    accentColor: 0xd19a3a,
    isDefault: false,
  },
  {
    id: 'counter_jamdani_runner',
    name: 'Crimson Jamdani Runner',
    description: 'Woven Dhaka Jamdani geometric textile runner draped along the counter.',
    category: 'counter',
    cost: 16,
    previewKey: null,
    accentColor: 0xb64342,
    isDefault: false,
  },

  // Kitchen
  {
    id: 'kitchen_default',
    name: 'Oak Prep Bench',
    description: 'Standard clean butcher-block fuchka preparation counter.',
    category: 'kitchen',
    cost: 0,
    previewKey: null,
    accentColor: 0xc99c6e,
    isDefault: true,
  },
  {
    id: 'kitchen_terracotta_mat',
    name: 'Terracotta Craft Mat',
    description: 'Hand-stitched terracotta & cream assembly mat framing the prep plate.',
    category: 'kitchen',
    cost: 15,
    previewKey: null,
    accentColor: 0xc96548,
    isDefault: false,
  },
  {
    id: 'kitchen_brass_tok_pot',
    name: 'Heirloom Brass Tok Trim',
    description: 'Gleaming engraved brass rim & warm glow around your Tamarind Tok pot.',
    category: 'kitchen',
    cost: 20,
    previewKey: ASSET_KEYS.PREP_BIN_TAMARIND_TOK,
    accentColor: 0xd9a138,
    isDefault: false,
  },

  // Exterior
  {
    id: 'exterior_default',
    name: 'Clear Archway Glass',
    description: 'Unadorned sunlit storefront glass looking out to the neighborhood street.',
    category: 'exterior',
    cost: 0,
    previewKey: null,
    accentColor: 0xa9c9d4,
    isDefault: true,
  },
  {
    id: 'exterior_warm_lanterns',
    name: 'Bengal Street Lanterns',
    description: 'Trio of coral, marigold & cream festive hanging lanterns in the storefront window.',
    category: 'exterior',
    cost: 16,
    previewKey: ASSET_KEYS.SHOP_DECO_WARM_LANTERNS,
    accentColor: 0xe36b54,
    isDefault: false,
  },

  // Tabletop
  {
    id: 'tabletop_default',
    name: 'Classic Ceramic Plate',
    description: 'Everyday speckled cream ceramic serving plates and cozy bare tables.',
    category: 'tabletop',
    cost: 0,
    previewKey: ASSET_KEYS.PREP_PLATE_BASE,
    accentColor: 0xe6d7c1,
    isDefault: true,
  },
  {
    id: 'tabletop_brass_thali',
    name: 'Engraved Brass Thali Rim',
    description: 'Serves every fuchka order on an ornate gleaming Bengali brass-rimmed thali.',
    category: 'tabletop',
    cost: 18,
    previewKey: ASSET_KEYS.PREP_PLATE_BASE,
    accentColor: 0xd69d3b,
    isDefault: false,
  },
  {
    id: 'tabletop_flower_vase',
    name: 'Marigold Table Vases',
    description: 'Fresh terracotta marigold bud vases brightening every cafe table.',
    category: 'tabletop',
    cost: 12,
    previewKey: null,
    accentColor: 0xea8b34,
    isDefault: false,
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
