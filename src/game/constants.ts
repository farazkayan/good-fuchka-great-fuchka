export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const RENDER_SCALE = 2;
export const TEXT_RESOLUTION = 3;

export const VIEW_TRANSITION_DURATION_MS = 420;
export const SCENE_FADE_DURATION_MS = 260;

export const SCENE_KEYS = {
  BOOT: 'BootScene',
  PRELOAD: 'PreloadScene',
  MAIN_MENU: 'MainMenuScene',
  RESTAURANT: 'RestaurantScene',
} as const;

export const REGISTRY_KEYS = {
  AUTOSTART: 'autostart',
} as const;

export const FONTS = {
  // "Baloo Da 2" only supplies the ৳ sign, which the Latin faces lack
  TITLE: '"Fredoka", "Baloo Da 2", "Plus Jakarta Sans", system-ui, sans-serif',
  DISPLAY: '"Fraunces", Georgia, "Times New Roman", serif',
  UI: '"Plus Jakarta Sans", "Baloo Da 2", system-ui, -apple-system, sans-serif',
} as const;

export const COLORS = {
  // Outlines & text
  INK: 0x2b1b12,
  INK_HEX: '#2B1B12',
  PLUM_INK: 0x4d2427,
  PLUM_INK_HEX: '#4D2427',
  INK_MUTED_HEX: '#5C4030',
  CREAM_TEXT_HEX: '#FFF8EC',

  // Traditional Bangladeshi shop walls & surfaces
  WALL_CREAM: 0xf5e6ca,
  WALL_ARCH: 0xe8d0a6,
  WALL_SHADOW: 0xdec092,
  BRICK_BASE: 0xc56241,
  BRICK_ALT: 0xb25234,
  BRICK_LIGHT: 0xd37453,
  BRICK_MORTAR: 0xe7cca5,

  // Heritage awning & festive rickshaw trim
  GREEN_PRIMARY: 0x1a6b48,
  GREEN_HOVER: 0x218258,
  GREEN_PRESSED: 0x135136,
  MARIGOLD: 0xe5a638,
  MARIGOLD_BRIGHT: 0xf4be52,
  CRIMSON: 0xc73e3a,
  TEAL_ACCENT: 0x1f7a72,

  // Wood counter & furniture
  WOOD_DARK: 0x522c17,
  WOOD_MID: 0x7a4526,
  WOOD_LIGHT: 0x9c5e36,
  WOOD_HIGHLIGHT: 0xb77448,

  // Food & vessels
  FUCHKA_GOLD: 0xd98a32,
  FUCHKA_SHADE: 0xb86d1f,
  FUCHKA_LIGHT: 0xf2ba6b,
  CLAY_POT: 0xba5735,
  CLAY_TRIM: 0xf3dec0,
  TOK_DARK: 0x5e2b15,
  TOK_AMBER: 0x87431f,
  STEEL_BASE: 0xcfd6db,
  STEEL_MID: 0xa6b2ba,
  STEEL_LIGHT: 0xe8edf0,
  BANANA_LEAF: 0x3b7d42,
  BANANA_LEAF_LIGHT: 0x509956,

  // UI parchment & surfaces
  PAPER: 0xfffbf2,
  PAPER_SHADE: 0xf1e4cc,
  CHALKBOARD: 0x23362f,
  LANTERN_GLOW: 0xffe494,

  // Prep bench
  PREP_WALL: 0xead7b7,
  PREP_COUNTER: 0xd8c3a0,
  PREP_COUNTER_EDGE: 0x8a5230,
  MAT_WOVEN: 0xc89d60,
} as const;
