export const LOADING_ASSET_KEYS = {
  LOADING_PREP_BG: 'loading_prep_bg',
  LOADING_FUCHKA_PLATE: 'loading_fuchka_plate',
  LOADING_TOK_LADLE: 'loading_tok_ladle',
  LOADING_FUCHKA_ICON: 'loading_fuchka_icon',
} as const;

export const ASSET_KEYS = {
  // Title screen storybook assets (unchanged)
  TITLE_STREET_BG: 'title_street_bg',
  TITLE_FUCHKA_EMBLEM: 'title_fuchka_emblem',
  TITLE_MASCOT_MAMA: 'title_mascot_mama',
  TITLE_TOK_STICKER: 'title_tok_sticker',

  // Main restaurant counter screen layered assets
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

  // Existing preparation view assets
  BG_PREP_BENCH: 'bg_prep_bench',
  PROP_FUCHKA_SHELLS: 'prop_fuchka_shells',
  PROP_TAMARIND_TOK: 'prop_tamarind_tok',
  PROP_ALOO_CHOLA_BOWL: 'prop_aloo_chola_bowl',
} as const;

export type LoadingAssetKey =
  (typeof LOADING_ASSET_KEYS)[keyof typeof LOADING_ASSET_KEYS];
export type AssetKey = (typeof ASSET_KEYS)[keyof typeof ASSET_KEYS];

export interface ImageAssetEntry<K extends string = AssetKey> {
  readonly key: K;
  readonly path: string;
  readonly group: 'loading' | 'title' | 'counter' | 'prep';
  readonly essential: boolean;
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
 * Ultra-lightweight loading-screen art loaded during BootScene so PreloadScene
 * displays the illustrated "Preparing the Restaurant" scene immediately on frame 1.
 */
export const LOADING_ASSET_MANIFEST: readonly ImageAssetEntry<LoadingAssetKey>[] = [
  {
    key: LOADING_ASSET_KEYS.LOADING_PREP_BG,
    path: '/assets/loading/loading_prep_bg.jpg',
    group: 'loading',
    essential: false,
    category: 'backgrounds',
  },
  {
    key: LOADING_ASSET_KEYS.LOADING_FUCHKA_PLATE,
    path: '/assets/loading/loading_fuchka_plate.png',
    group: 'loading',
    essential: false,
    category: 'food',
  },
  {
    key: LOADING_ASSET_KEYS.LOADING_TOK_LADLE,
    path: '/assets/loading/loading_tok_ladle.png',
    group: 'loading',
    essential: false,
    category: 'equipment',
  },
  {
    key: LOADING_ASSET_KEYS.LOADING_FUCHKA_ICON,
    path: '/assets/loading/loading_fuchka_icon.png',
    group: 'loading',
    essential: false,
    category: 'food',
  },
];

/**
 * Central manifest of essential hand-drawn 2D gameplay artwork stored under `public/assets/`.
 * Loaded by PreloadScene with cache deduplication so already-loaded scenes transition immediately.
 */
export const IMAGE_ASSET_MANIFEST: readonly ImageAssetEntry[] = [
  {
    key: ASSET_KEYS.TITLE_STREET_BG,
    path: '/assets/title/title_street_bg.jpg',
    group: 'title',
    essential: true,
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.TITLE_FUCHKA_EMBLEM,
    path: '/assets/title/title_fuchka_emblem.png',
    group: 'title',
    essential: true,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.TITLE_MASCOT_MAMA,
    path: '/assets/title/title_mascot_mama.png',
    group: 'title',
    essential: true,
    category: 'characters',
  },
  {
    key: ASSET_KEYS.TITLE_TOK_STICKER,
    path: '/assets/title/title_tok_sticker.png',
    group: 'title',
    essential: true,
    category: 'props',
  },
  {
    key: ASSET_KEYS.COUNTER_INTERIOR_BG,
    path: '/assets/counter/restaurant_interior_bg.jpg',
    group: 'counter',
    essential: true,
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.COUNTER_SLAB_FG,
    path: '/assets/counter/counter_slab_fg.png',
    group: 'counter',
    essential: true,
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.COUNTER_POS_REGISTER,
    path: '/assets/counter/prop_pos_register.png',
    group: 'counter',
    essential: true,
    category: 'equipment',
  },
  {
    key: ASSET_KEYS.COUNTER_TIP_JAR,
    path: '/assets/counter/prop_tip_jar.png',
    group: 'counter',
    essential: true,
    category: 'props',
  },
  {
    key: ASSET_KEYS.COUNTER_SPICE_CADDY,
    path: '/assets/counter/prop_spice_caddy.png',
    group: 'counter',
    essential: true,
    category: 'props',
  },
  {
    key: ASSET_KEYS.CUSTOMER_CLARA_NEUTRAL,
    path: '/assets/characters/customer_clara_neutral.png',
    group: 'counter',
    essential: true,
    category: 'characters',
  },
  {
    key: ASSET_KEYS.CUSTOMER_CLARA_EXPLAINING,
    path: '/assets/characters/customer_clara_explaining.png',
    group: 'counter',
    essential: true,
    category: 'characters',
  },
  {
    key: ASSET_KEYS.CUSTOMER_CLARA_HAPPY,
    path: '/assets/characters/customer_clara_happy.png',
    group: 'counter',
    essential: true,
    category: 'characters',
  },
  {
    key: ASSET_KEYS.HUD_ICON_SUN,
    path: '/assets/ui/hud_icon_sun.png',
    group: 'counter',
    essential: true,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.HUD_ICON_MOOD,
    path: '/assets/ui/hud_icon_mood.png',
    group: 'counter',
    essential: true,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.HUD_ICON_CASH,
    path: '/assets/ui/hud_icon_cash.png',
    group: 'counter',
    essential: true,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.BG_PREP_BENCH,
    path: '/assets/backgrounds/prep_bench_bg.jpg',
    group: 'prep',
    essential: true,
    category: 'backgrounds',
  },
  {
    key: ASSET_KEYS.PROP_FUCHKA_SHELLS,
    path: '/assets/props/fuchka_shells_basket.png',
    group: 'prep',
    essential: true,
    category: 'food',
  },
  {
    key: ASSET_KEYS.PROP_TAMARIND_TOK,
    path: '/assets/props/tamarind_tok_pot.png',
    group: 'prep',
    essential: true,
    category: 'ingredients',
  },
  {
    key: ASSET_KEYS.PROP_ALOO_CHOLA_BOWL,
    path: '/assets/props/aloo_chola_bowl.png',
    group: 'prep',
    essential: true,
    category: 'ingredients',
  },
];
