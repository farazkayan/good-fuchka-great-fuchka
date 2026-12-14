export const ASSET_KEYS = {
  // Title screen storybook assets
  TITLE_STREET_BG: 'title_street_bg',
  TITLE_FUCHKA_EMBLEM: 'title_fuchka_emblem',
  TITLE_MASCOT_MAMA: 'title_mascot_mama',
  TITLE_TOK_STICKER: 'title_tok_sticker',

  // Counter & preparation scene assets
  BG_COUNTER_SHOP: 'bg_counter_shop',
  BG_COUNTER_FOREGROUND: 'bg_counter_foreground',
  BG_PREP_BENCH: 'bg_prep_bench',
  CHAR_CUSTOMER_TARIQ: 'char_customer_tariq',
  PROP_FUCHKA_SHELLS: 'prop_fuchka_shells',
  PROP_TAMARIND_TOK: 'prop_tamarind_tok',
  PROP_ALOO_CHOLA_BOWL: 'prop_aloo_chola_bowl',
} as const;

export type AssetKey = (typeof ASSET_KEYS)[keyof typeof ASSET_KEYS];

export interface ImageAssetEntry {
  readonly key: AssetKey;
  readonly path: string;
  readonly category:
    | 'backgrounds'
    | 'characters'
    | 'food'
    | 'ingredients'
    | 'equipment'
    | 'props'
    | 'ui';
}

/**
 * Central manifest of original hand-drawn 2D artwork stored under `public/assets/`.
 * Loaded by PreloadScene before entering MainMenuScene or RestaurantScene.
 */
export const IMAGE_ASSET_MANIFEST: readonly ImageAssetEntry[] = [
  {
    key: ASSET_KEYS.TITLE_STREET_BG,
    path: '/assets/title/title_street_bg.jpg',
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.TITLE_FUCHKA_EMBLEM,
    path: '/assets/title/title_fuchka_emblem.png',
    category: 'ui',
  },
  {
    key: ASSET_KEYS.TITLE_MASCOT_MAMA,
    path: '/assets/title/title_mascot_mama.png',
    category: 'characters',
  },
  {
    key: ASSET_KEYS.TITLE_TOK_STICKER,
    path: '/assets/title/title_tok_sticker.png',
    category: 'props',
  },
  {
    key: ASSET_KEYS.BG_COUNTER_SHOP,
    path: '/assets/backgrounds/counter_bg.jpg',
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.BG_COUNTER_FOREGROUND,
    path: '/assets/backgrounds/counter_foreground.png',
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.BG_PREP_BENCH,
    path: '/assets/backgrounds/prep_bench_bg.jpg',
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.CHAR_CUSTOMER_TARIQ,
    path: '/assets/characters/customer_tariq.png',
    category: 'characters',
  },
  {
    key: ASSET_KEYS.PROP_FUCHKA_SHELLS,
    path: '/assets/props/fuchka_shells_basket.png',
    category: 'food',
  },
  {
    key: ASSET_KEYS.PROP_TAMARIND_TOK,
    path: '/assets/props/tamarind_tok_pot.png',
    category: 'ingredients',
  },
  {
    key: ASSET_KEYS.PROP_ALOO_CHOLA_BOWL,
    path: '/assets/props/aloo_chola_bowl.png',
    category: 'ingredients',
  },
];
