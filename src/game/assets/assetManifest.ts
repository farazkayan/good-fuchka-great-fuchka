export const ASSET_KEYS = {
  // Title screen storybook assets (unchanged)
  TITLE_STREET_BG: 'title_street_bg',
  TITLE_FUCHKA_EMBLEM: 'title_fuchka_emblem',
  TITLE_MASCOT_MAMA: 'title_mascot_mama',
  TITLE_TOK_STICKER: 'title_tok_sticker',

  // Task 002: Main restaurant counter screen layered assets
  COUNTER_INTERIOR_BG: 'counter_interior_bg',
  COUNTER_SLAB_FG: 'counter_slab_fg',
  COUNTER_POS_REGISTER: 'counter_pos_register',
  COUNTER_TIP_JAR: 'counter_tip_jar',
  COUNTER_SPICE_CADDY: 'counter_spice_caddy',
  CUSTOMER_CLARA_NEUTRAL: 'customer_clara_neutral',
  CUSTOMER_CLARA_EXPLAINING: 'customer_clara_explaining',
  CUSTOMER_CLARA_HAPPY: 'customer_clara_happy',
  HUD_ICON_SUN: 'hud_icon_sun',
  HUD_ICON_MOOD: 'hud_icon_mood',
  HUD_ICON_CASH: 'hud_icon_cash',

  // Existing preparation view assets (preserved untouched)
  BG_PREP_BENCH: 'bg_prep_bench',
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
    key: ASSET_KEYS.COUNTER_INTERIOR_BG,
    path: '/assets/counter/restaurant_interior_bg.jpg',
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.COUNTER_SLAB_FG,
    path: '/assets/counter/counter_slab_fg.png',
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.COUNTER_POS_REGISTER,
    path: '/assets/counter/prop_pos_register.png',
    category: 'equipment',
  },
  {
    key: ASSET_KEYS.COUNTER_TIP_JAR,
    path: '/assets/counter/prop_tip_jar.png',
    category: 'props',
  },
  {
    key: ASSET_KEYS.COUNTER_SPICE_CADDY,
    path: '/assets/counter/prop_spice_caddy.png',
    category: 'props',
  },
  {
    key: ASSET_KEYS.CUSTOMER_CLARA_NEUTRAL,
    path: '/assets/characters/customer_clara_neutral.png',
    category: 'characters',
  },
  {
    key: ASSET_KEYS.CUSTOMER_CLARA_EXPLAINING,
    path: '/assets/characters/customer_clara_explaining.png',
    category: 'characters',
  },
  {
    key: ASSET_KEYS.CUSTOMER_CLARA_HAPPY,
    path: '/assets/characters/customer_clara_happy.png',
    category: 'characters',
  },
  {
    key: ASSET_KEYS.HUD_ICON_SUN,
    path: '/assets/ui/hud_icon_sun.png',
    category: 'ui',
  },
  {
    key: ASSET_KEYS.HUD_ICON_MOOD,
    path: '/assets/ui/hud_icon_mood.png',
    category: 'ui',
  },
  {
    key: ASSET_KEYS.HUD_ICON_CASH,
    path: '/assets/ui/hud_icon_cash.png',
    category: 'ui',
  },
  {
    key: ASSET_KEYS.BG_PREP_BENCH,
    path: '/assets/backgrounds/prep_bench_bg.jpg',
    category: 'backgrounds',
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
