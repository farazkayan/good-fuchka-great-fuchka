import rawManifest from '../../../public/assets/restaurant/asset-manifest.json';
import type {
  AnchorCategoryId,
  AtlasCellCrop,
  CategoryMeta,
  CustomizationCategoryId,
  CustomizationItemDef,
  CustomizationSurfaceType,
  RuntimeCropPart,
  ShadowFootprintKind,
  StructuralAssetDef,
  WindowMountStyle,
} from './customizationTypes';

interface ManifestAtlasItem {
  readonly row: number;
  readonly col: number;
  readonly key: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly borderTouchPixels: number;
  readonly localBounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

interface ManifestAssetEntry {
  readonly id: string;
  readonly filename: string;
  readonly publicUrl: string;
  readonly category: string;
  readonly subcategory: string;
  readonly assetType: string;
  readonly isDefault: boolean;
  readonly width: number;
  readonly height: number;
  readonly intendedUsage: string;
  readonly atlasProperties?: {
    readonly items: readonly ManifestAtlasItem[];
  };
}

interface AssetManifestFile {
  readonly totalAssets: number;
  readonly assets: readonly ManifestAssetEntry[];
}

const MANIFEST = rawManifest as unknown as AssetManifestFile;

/** Derived surface mask assets generated non-destructively from interior_shell_master & counter_slab_oak_default. */
export const SURFACE_MASK_URLS = {
  wall: '/assets/restaurant/masks/wall_plaster_mask.png',
  floor: '/assets/restaurant/masks/floor_surface_mask.png',
  counter: '/assets/restaurant/masks/counter_finish_mask.png',
} as const;

export const CUSTOMIZATION_CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'walls',
    label: 'Wall Finishes',
    shortLabel: 'Walls',
    isSurface: true,
    surfaceType: 'wall',
    description: 'Plaster, limewash, beadboard, and wallpaper for the dining room walls.',
  },
  {
    id: 'flooring',
    label: 'Flooring',
    shortLabel: 'Floor',
    isSurface: true,
    surfaceType: 'floor',
    description: 'Tile, quarry stone, slate, and herringbone parquet floors.',
  },
  {
    id: 'counter',
    label: 'Counter Finish',
    shortLabel: 'Counter',
    isSurface: true,
    surfaceType: 'counter',
    description: 'Full-width service counter slab and harmonised front panelling.',
  },
  {
    id: 'tables',
    label: 'Dining Tables',
    shortLabel: 'Tables',
    isSurface: false,
    description: 'Independent café dining tables across the dining room.',
  },
  {
    id: 'chairs',
    label: 'Dining Chairs',
    shortLabel: 'Chairs',
    isSurface: false,
    description: 'Independent café chairs that pair freely around every dining table.',
  },
  {
    id: 'benches',
    label: 'Window Seating',
    shortLabel: 'Bench',
    isSurface: false,
    description: 'Cosy upholstered banquette and window-side console seating.',
  },
  {
    id: 'ceiling_lights',
    label: 'Ceiling Lights',
    shortLabel: 'Pendants',
    isSurface: false,
    description: 'Pendant lamps hanging from the Maple Row timber beams.',
  },
  {
    id: 'wall_lights',
    label: 'Wall Sconces',
    shortLabel: 'Sconces',
    isSurface: false,
    description: 'Warm brass and milk-glass wall sconces flanking the room.',
  },
  {
    id: 'plants',
    label: 'Potted Plants',
    shortLabel: 'Plants',
    isSurface: false,
    description: 'Lush floor planters adding greenery to the sunlit corners.',
  },
  {
    id: 'floor_decor',
    label: 'Rugs & Floor',
    shortLabel: 'Rugs',
    isSurface: false,
    description: 'Braided rugs, kilim runners, floor poufs, baskets, and A-frame signs.',
  },
  {
    id: 'wall_decor',
    label: 'Wall Decor',
    shortLabel: 'Wall Art',
    isSurface: false,
    description: 'Chalkboards, framed prints, clocks, shelves, and hanging planters.',
  },
  {
    id: 'tabletop_decor',
    label: 'Tabletop',
    shortLabel: 'Tabletop',
    isSurface: false,
    description: 'Condiment caddies, chai cups, mini planters, and table accents.',
  },
  {
    id: 'windows',
    label: 'Windows',
    shortLabel: 'Windows',
    isSurface: false,
    description: 'Coordinated drapes, café curtains, and woven blinds across the storefront bays.',
  },
  {
    id: 'seasonal',
    label: 'Seasonal',
    shortLabel: 'Seasonal',
    isSurface: false,
    description: 'Festive seasonal garlands draped cleanly along the upper window beams.',
  },
] as const;

export const CUSTOMIZATION_CATEGORY_BY_ID: Readonly<
  Record<CustomizationCategoryId, CategoryMeta>
> = Object.fromEntries(
  CUSTOMIZATION_CATEGORIES.map((c) => [c.id, c]),
) as Record<CustomizationCategoryId, CategoryMeta>;

interface ItemTuning {
  readonly displayName: string;
  readonly shortDescription: string;
  readonly price: number;
  readonly category?: CustomizationCategoryId;
  readonly compatibleCategories?: readonly AnchorCategoryId[];
  readonly isCompoundSet?: boolean;
  readonly runtimeCropPart?: RuntimeCropPart;
  readonly windowMountStyle?: WindowMountStyle;
  readonly shadowKind?: ShadowFootprintKind;
  readonly scaleAdjust?: number;
  readonly offsetY?: number;
}

const ASSET_TUNING: Readonly<Record<string, ItemTuning>> = {
  // Architectural counter default
  counter_slab_oak_default: {
    displayName: 'Warm Oak Counter',
    shortDescription: 'Classic hand-planed warm oak front service counter.',
    price: 0,
    category: 'counter',
  },
  // Counter surface alternatives
  counter_finish_smoked_walnut: {
    displayName: 'Smoked Walnut Slab',
    shortDescription: 'Deep grain smoked walnut counter with satin oil sheen.',
    price: 72,
    category: 'counter',
  },
  counter_finish_forest_green: {
    displayName: 'Heritage Green Enamel',
    shortDescription: 'Rich botanical green stone counter with heirloom warmth.',
    price: 84,
    category: 'counter',
  },
  counter_finish_charcoal_soapstone: {
    displayName: 'Charcoal Soapstone',
    shortDescription: 'Velvety honed dark soapstone slab with fine veining.',
    price: 92,
    category: 'counter',
  },
  counter_finish_ivory_marble: {
    displayName: 'Veined Ivory Marble',
    shortDescription: 'Bright hand-honed marble counter with subtle honey veins.',
    price: 108,
    category: 'counter',
  },

  // Wall surface finishes
  interior_wall_cream_plaster: {
    displayName: 'Warm Cream Plaster',
    shortDescription: 'Original sunlit lime plaster between Maple Row brick & timber.',
    price: 0,
    category: 'walls',
  },
  interior_wall_apricot_limewash: {
    displayName: 'Apricot Limewash',
    shortDescription: 'Soft sunset-apricot brushed limewash for golden warmth.',
    price: 64,
    category: 'walls',
  },
  interior_wall_dusty_blue_beadboard: {
    displayName: 'Dusty Blue Beadboard',
    shortDescription: 'Painted vertical timber panelling in calm heritage slate-blue.',
    price: 78,
    category: 'walls',
  },
  interior_wall_sage_botanical: {
    displayName: 'Sage Botanical Wallpaper',
    shortDescription: 'Hand-printed leafy botanical pattern on muted sage linen.',
    price: 88,
    category: 'walls',
  },
  interior_wall_terracotta_floral: {
    displayName: 'Terracotta Floral Wallpaper',
    shortDescription: 'Warm clay block-print floral motif inspired by Dhaka textiles.',
    price: 96,
    category: 'walls',
  },

  // Floor surface finishes
  interior_floor_checkered_sage: {
    displayName: 'Sage Checkered Tile',
    shortDescription: 'Classic Maple Row cream and sage checkered café tiles.',
    price: 0,
    category: 'flooring',
  },
  interior_floor_terracotta_quarry: {
    displayName: 'Terracotta Quarry Tile',
    shortDescription: 'Sun-baked clay tiles with cosy neighbourhood patina.',
    price: 68,
    category: 'flooring',
  },
  interior_floor_honey_oak_herringbone: {
    displayName: 'Honey Oak Herringbone',
    shortDescription: 'Warm interlocked oak parquet floorboards.',
    price: 86,
    category: 'flooring',
  },
  interior_floor_charcoal_slate: {
    displayName: 'Charcoal Slate Tile',
    shortDescription: 'Cool cleft slate flagstones for modern contrast.',
    price: 94,
    category: 'flooring',
  },
  interior_floor_blue_encaustic: {
    displayName: 'Indigo Encaustic Tile',
    shortDescription: 'Artisan patterned cobalt & ivory cement tiles.',
    price: 106,
    category: 'flooring',
  },

  // Furniture — tables, chairs, benches (default bistro asset cleanly split into standalone table + standalone chair at runtime)
  furniture_bistro_default: {
    displayName: 'Classic Oak Bistro Table',
    shortDescription: 'Warm hand-turned oak café table pairing with any dining chair.',
    price: 0,
    category: 'tables',
    compatibleCategories: ['tables'],
    isCompoundSet: false,
    runtimeCropPart: 'bistro_table',
    shadowKind: 'table_round',
    scaleAdjust: 1.0,
  },
  furniture_round_marble_table: {
    displayName: 'Round Marble Bistro Table',
    shortDescription: 'Café marble-top pedestal table ready for custom chairs.',
    price: 74,
    category: 'tables',
    compatibleCategories: ['tables'],
    shadowKind: 'table_round',
    scaleAdjust: 0.98,
  },
  furniture_square_walnut_table: {
    displayName: 'Square Walnut Table',
    shortDescription: 'Sturdy dark walnut dining table with turned wood legs.',
    price: 82,
    category: 'tables',
    compatibleCategories: ['tables'],
    shadowKind: 'table_square',
    scaleAdjust: 1.0,
  },
  furniture_window_side_table: {
    displayName: 'Window Console Table',
    shortDescription: 'Slim timber console table tucked neatly beneath the bay window.',
    price: 68,
    category: 'benches',
    compatibleCategories: ['benches', 'tables'],
    shadowKind: 'bench',
    scaleAdjust: 0.96,
  },
  furniture_upholstered_window_bench: {
    displayName: 'Upholstered Window Bench',
    shortDescription: 'Plush cushioned timber banquette built for sunlit window bays.',
    price: 92,
    category: 'benches',
    compatibleCategories: ['benches'],
    shadowKind: 'bench',
    scaleAdjust: 1.04,
  },
  furniture_bentwood_chair: {
    displayName: 'Classic Bentwood Chair',
    shortDescription: 'Steam-bent beechwood bistro chair with airy curved back.',
    price: 48,
    category: 'chairs',
    compatibleCategories: ['chairs'],
    shadowKind: 'chair',
    scaleAdjust: 0.96,
  },
  furniture_cane_back_chair: {
    displayName: 'Woven Cane-Back Chair',
    shortDescription: 'Hand-woven rattan cane dining chair in warm honey timber.',
    price: 56,
    category: 'chairs',
    compatibleCategories: ['chairs'],
    shadowKind: 'chair',
    scaleAdjust: 0.98,
  },

  // Lighting — ceiling & wall
  pendant_lamps_terracotta_default: {
    displayName: 'Terracotta Dome Pendant',
    shortDescription: 'Original warm clay-shaded ceiling pendant lamp.',
    price: 0,
    category: 'ceiling_lights',
    compatibleCategories: ['ceiling_lights'],
  },
  lighting_antique_brass_dome_pendant: {
    displayName: 'Antique Brass Pendant',
    shortDescription: 'Brushed heirloom brass dome lamp casting a warm glow.',
    price: 58,
    category: 'ceiling_lights',
    compatibleCategories: ['ceiling_lights'],
  },
  lighting_forest_green_enamel_pendant: {
    displayName: 'Forest Enamel Barn Lamp',
    shortDescription: 'Deep heritage green enamel shade with brass neck.',
    price: 54,
    category: 'ceiling_lights',
    compatibleCategories: ['ceiling_lights'],
  },
  lighting_opal_globe_pendant: {
    displayName: 'Milk-Glass Opal Globe',
    shortDescription: 'Soft frosted opal glass sphere on a slim brass rod.',
    price: 64,
    category: 'ceiling_lights',
    compatibleCategories: ['ceiling_lights'],
  },
  lighting_woven_rattan_pendant: {
    displayName: 'Woven Rattan Basket Lamp',
    shortDescription: 'Hand-plaited bamboo & cane pendant for warm dappled light.',
    price: 62,
    category: 'ceiling_lights',
    compatibleCategories: ['ceiling_lights'],
  },
  lighting_antique_brass_wall_sconce: {
    displayName: 'Brass Wall Sconce',
    shortDescription: 'Single antique brass sconce mounted cleanly on side plaster.',
    price: 46,
    category: 'wall_lights',
    compatibleCategories: ['wall_lights'],
  },
  lighting_double_opal_wall_sconce: {
    displayName: 'Double Opal Wall Sconce',
    shortDescription: 'Twin milk-glass globes on a curved brass wall bracket.',
    price: 58,
    category: 'wall_lights',
    compatibleCategories: ['wall_lights'],
  },

  // Floor Plants
  plant_monstera_default: {
    displayName: 'Potted Monstera',
    shortDescription: 'Lush Swiss-cheese monstera in a hand-thrown terracotta pot.',
    price: 0,
    category: 'plants',
    compatibleCategories: ['plants'],
    shadowKind: 'plant',
  },
  plant_rubber_plant: {
    displayName: 'Glossy Rubber Fig',
    shortDescription: 'Deep emerald Ficus elastica in a stoneware floor planter.',
    price: 44,
    category: 'plants',
    compatibleCategories: ['plants'],
    shadowKind: 'plant',
  },
  plant_flowering_hibiscus: {
    displayName: 'Flowering Hibiscus',
    shortDescription: 'Vibrant coral-red hibiscus blooms bringing Bengal courtyard cheer.',
    price: 52,
    category: 'plants',
    compatibleCategories: ['plants'],
    shadowKind: 'plant',
  },
  plant_indoor_olive_tree: {
    displayName: 'Indoor Olive Tree',
    shortDescription: 'Silvery-green Mediterranean olive sapling in an aged clay pot.',
    price: 60,
    category: 'plants',
    compatibleCategories: ['plants'],
    shadowKind: 'plant',
  },
  plant_kentia_palm: {
    displayName: 'Tall Kentia Palm',
    shortDescription: 'Graceful arching palm fronds framing the dining room corners.',
    price: 64,
    category: 'plants',
    compatibleCategories: ['plants'],
    shadowKind: 'plant',
  },

  // Floor & Wall single decorations
  rug_jute_default: {
    displayName: 'Braided Jute Rug',
    shortDescription: 'Hand-braided natural golden Bengal jute oval floor rug.',
    price: 0,
    category: 'floor_decor',
    compatibleCategories: ['floor_decor'],
    shadowKind: 'none',
  },
  wall_chalkboard_menu_default: {
    displayName: 'Chalkboard Menu Board',
    shortDescription: 'Framed timber café chalkboard listing daily fuchka specials.',
    price: 0,
    category: 'wall_decor',
    compatibleCategories: ['wall_decor'],
  },

  // Seasonal Garlands
  deco_spring_blossom_garland: {
    displayName: 'Spring Blossom Garland',
    shortDescription: 'Airy pink spring blossom swags for the sunlit timber beams.',
    price: 52,
    category: 'seasonal',
    compatibleCategories: ['seasonal'],
  },
  deco_summer_citrus_herb_garland: {
    displayName: 'Summer Citrus & Herb',
    shortDescription: 'Fresh lemon, lime, and fragrant herb garland for warm days.',
    price: 54,
    category: 'seasonal',
    compatibleCategories: ['seasonal'],
  },
  deco_autumn_wheat_foliage_garland: {
    displayName: 'Autumn Wheat & Foliage',
    shortDescription: 'Golden harvest wheat sheaves and russet autumn maple leaves.',
    price: 56,
    category: 'seasonal',
    compatibleCategories: ['seasonal'],
  },
  deco_winter_evergreen_berry_garland: {
    displayName: 'Winter Evergreen & Berry',
    shortDescription: 'Pine boughs dotted with bright winter berries and warm charm.',
    price: 58,
    category: 'seasonal',
    compatibleCategories: ['seasonal'],
  },

  // Window Treatments (with accurate architectural mount styles)
  window_lace_cafe_curtains: {
    displayName: 'Lace Café Curtains',
    shortDescription: 'Delicate scalloped cream lace half-curtains letting daylight pour in.',
    price: 46,
    category: 'windows',
    compatibleCategories: ['windows'],
    windowMountStyle: 'cafe_half',
  },
  window_terracotta_gingham_curtains: {
    displayName: 'Terracotta Gingham',
    shortDescription: 'Cheerful woven clay-and-cream gingham café curtains.',
    price: 52,
    category: 'windows',
    compatibleCategories: ['windows'],
    windowMountStyle: 'cafe_half',
  },
  window_bamboo_roman_blind: {
    displayName: 'Bamboo Roman Blind',
    shortDescription: 'Hand-rolled natural woven bamboo window shade.',
    price: 58,
    category: 'windows',
    compatibleCategories: ['windows'],
    windowMountStyle: 'roman_blind',
  },
  window_sage_linen_curtains: {
    displayName: 'Sage Linen Drapes',
    shortDescription: 'Soft tied-back sage linen curtains framing Maple Row outside.',
    price: 64,
    category: 'windows',
    compatibleCategories: ['windows'],
    windowMountStyle: 'full_drapes',
  },
};

/** Tuning for Atlas 01 (wall/hanging) & Atlas 02 (tabletop/floor) individual cell items. */
const ATLAS_ITEM_TUNING: Readonly<
  Record<
    string,
    {
      readonly price: number;
      readonly category: AnchorCategoryId;
      readonly shortDescription: string;
      readonly shadowKind?: ShadowFootprintKind;
      readonly scaleAdjust?: number;
      readonly offsetY?: number;
    }
  >
> = {
  // Atlas 01 — 16 Wall & Hanging Decor Items
  framed_fern_print: {
    price: 28,
    category: 'wall_decor',
    shortDescription: 'Pressed botanical fern illustration in a slim oak frame.',
  },
  framed_thali_art: {
    price: 36,
    category: 'wall_decor',
    shortDescription: 'Hand-painted celebration of a traditional Bengali thali.',
  },
  ornate_floral_frame: {
    price: 38,
    category: 'wall_decor',
    shortDescription: 'Vintage gilded frame enclosing a warm gouache bouquet.',
  },
  roman_wall_clock: {
    price: 42,
    category: 'wall_decor',
    shortDescription: 'Classic café wall clock with warm cream face and dark hands.',
  },
  hanging_wood_plaque: {
    price: 26,
    category: 'wall_decor',
    shortDescription: 'Carved wooden café plaque suspended from a twine cord.',
  },
  hanging_mini_chalkboard: {
    price: 30,
    category: 'wall_decor',
    shortDescription: 'Compact hanging chalkboard sign for today’s secret spice note.',
  },
  spice_jar_wall_shelf: {
    price: 44,
    category: 'wall_decor',
    shortDescription: 'Timber wall rack displaying glass jars of whole Bengal spices.',
  },
  decorative_floral_plate: {
    price: 32,
    category: 'wall_decor',
    shortDescription: 'Hand-glazed floral ceramic wall plate.',
  },
  wall_ivy_bracket: {
    price: 34,
    category: 'wall_decor',
    shortDescription: 'Trailing green ivy cascading from a wrought wall bracket.',
  },
  hanging_flower_basket: {
    price: 38,
    category: 'wall_decor',
    shortDescription: 'Braided wicker basket overflowing with sunny blooms.',
  },
  window_planter_box: {
    price: 36,
    category: 'wall_decor',
    shortDescription: 'Wooden herb & blossom planter box mounted along the wall rail.',
  },
  wildflower_ceramic_vase: {
    price: 30,
    category: 'wall_decor',
    shortDescription: 'Painted ceramic wall pocket filled with meadow wildflowers.',
  },
  stained_glass_suncatcher: {
    price: 40,
    category: 'wall_decor',
    shortDescription: 'Amber and teal leaded-glass medallion catching afternoon sun.',
  },
  fabric_pennant_bunting: {
    price: 28,
    category: 'wall_decor',
    shortDescription: 'Cheerful stitched cotton bunting flags for festive days.',
  },
  ornate_oval_mirror: {
    price: 48,
    category: 'wall_decor',
    shortDescription: 'Antique brass-framed oval mirror brightening the side wall.',
  },
  woven_basket_wall_disc: {
    price: 34,
    category: 'wall_decor',
    shortDescription: 'Hand-woven natural seagrass mandala wall disc.',
  },

  // Atlas 02 — 12 Tabletop & 4 Floor/Signage Decor Items
  wooden_condiment_caddy: {
    price: 22,
    category: 'tabletop_decor',
    shortDescription: 'Compact oak tabletop caddy stocked with chutneys and salt.',
  },
  glass_water_carafe: {
    price: 20,
    category: 'tabletop_decor',
    shortDescription: 'Chilled fluted glass carafe for guests dining in.',
  },
  water_tumbler_trio: {
    price: 24,
    category: 'tabletop_decor',
    shortDescription: 'Three hand-blown clear tumblers ready for table service.',
  },
  ceramic_napkin_holder: {
    price: 18,
    category: 'tabletop_decor',
    shortDescription: 'Warm cream stoneware holder filled with folded napkins.',
  },
  wildflower_bud_vase: {
    price: 22,
    category: 'tabletop_decor',
    shortDescription: 'Delicate glass bud vase with fresh neighborhood wildflowers.',
  },
  corked_spice_jars_pair: {
    price: 26,
    category: 'tabletop_decor',
    shortDescription: 'Pair of corked apothecary jars with bhaja masala & chili.',
  },
  chai_cup_and_saucer: {
    price: 24,
    category: 'tabletop_decor',
    shortDescription: 'Steaming porcelain masala chai cup on a painted saucer.',
  },
  fuchka_display_plate: {
    price: 30,
    category: 'tabletop_decor',
    shortDescription: 'Decorative clay showcase plate of crisp fuchka and tok.',
  },
  terracotta_succulent_pot: {
    price: 24,
    category: 'tabletop_decor',
    shortDescription: 'Tiny clay pot with a cheerful tabletop rosette succulent.',
  },
  potted_pink_blossoms: {
    price: 28,
    category: 'tabletop_decor',
    shortDescription: 'Miniature blooming pink flower pot for sunlit dining tables.',
  },
  painted_ceramic_leafy_pot: {
    price: 28,
    category: 'tabletop_decor',
    shortDescription: 'Patterned blue-and-white ceramic pot with glossy leaves.',
  },
  folded_woven_table_runner: {
    price: 26,
    category: 'tabletop_decor',
    shortDescription: 'Hand-loomed striped cotton table textile accent.',
  },
  // Floor & floor-standing items from Atlas 02
  wooden_aframe_menu_stand: {
    price: 42,
    category: 'floor_decor',
    shortDescription: 'Standing oak A-frame specials board for the dining floor.',
    shadowKind: 'plant',
    scaleAdjust: 0.78,
    offsetY: -8,
  },
  geometric_kilim_runner: {
    price: 48,
    category: 'floor_decor',
    shortDescription: 'Hand-woven geometric terracotta & cream kilim floor rug.',
    shadowKind: 'none',
    scaleAdjust: 1.05,
  },
  woven_jute_pouf: {
    price: 44,
    category: 'floor_decor',
    shortDescription: 'Cushioned braided jute floor pouf for relaxed corner seating.',
    shadowKind: 'plant',
    scaleAdjust: 0.68,
    offsetY: -4,
  },
  woven_linen_basket: {
    price: 38,
    category: 'floor_decor',
    shortDescription: 'Woven floor basket holding rolled linen throws and napkins.',
    shadowKind: 'plant',
    scaleAdjust: 0.66,
    offsetY: -4,
  },
};

function buildCatalogFromManifest(): {
  readonly structuralAssets: readonly StructuralAssetDef[];
  readonly items: readonly CustomizationItemDef[];
  readonly manifestAssetCount: number;
} {
  const structuralAssets: StructuralAssetDef[] = [];
  const items: CustomizationItemDef[] = [];

  for (const entry of MANIFEST.assets) {
    if (entry.id === 'interior_shell_master') {
      structuralAssets.push({
        id: entry.id,
        publicUrl: entry.publicUrl,
        width: entry.width,
        height: entry.height,
        role: 'interior_shell',
      });
      continue;
    }

    if (entry.id === 'window_glass_sheen_overlay') {
      structuralAssets.push({
        id: entry.id,
        publicUrl: entry.publicUrl,
        width: entry.width,
        height: entry.height,
        role: 'window_glass_sheen',
      });
      continue;
    }

    // Expand 4x4 atlases directly from manifest cell metadata
    if (entry.assetType === 'atlas' && entry.atlasProperties?.items) {
      for (const cell of entry.atlasProperties.items) {
        const tuning = ATLAS_ITEM_TUNING[cell.key];
        const category: AnchorCategoryId =
          tuning?.category ??
          (entry.id === 'deco_shop_upgrade_atlas_01'
            ? 'wall_decor'
            : 'tabletop_decor');
        const safeTopPadPx =
          cell.borderTouchPixels > 0 && cell.y > 0 ? 3 : 0;
        const atlasCell: AtlasCellCrop = {
          atlasId: entry.id,
          atlasUrl: entry.publicUrl,
          row: cell.row,
          col: cell.col,
          x: cell.x,
          y: cell.y,
          width: cell.width,
          height: cell.height,
          localBounds: cell.localBounds,
          borderTouchPixels: cell.borderTouchPixels,
          safeTopPadPx,
        };
        items.push({
          id: `atlas_${cell.key}`,
          manifestAssetId: entry.id,
          displayName: cell.label,
          shortDescription:
            tuning?.shortDescription ?? `${cell.label} for your dining room.`,
          category,
          compatibleCategories: [category],
          isDefault: false,
          ...(tuning?.shadowKind ? { shadowKind: tuning.shadowKind } : {}),
          price: tuning?.price ?? 28,
          publicUrl: entry.publicUrl,
          sourceWidth: cell.width,
          sourceHeight: cell.height,
          atlasCell,
          scaleAdjust: tuning?.scaleAdjust,
          offsetY: tuning?.offsetY,
        });
      }
      continue;
    }

    const tuning = ASSET_TUNING[entry.id];
    const resolvedCategory = inferCategoryFromManifestEntry(entry, tuning);
    const surfaceType = inferSurfaceType(resolvedCategory);
    const compatibleCategories: readonly AnchorCategoryId[] =
      surfaceType !== undefined
        ? []
        : tuning?.compatibleCategories ?? [resolvedCategory as AnchorCategoryId];

    items.push({
      id: entry.id,
      manifestAssetId: entry.id,
      displayName: tuning?.displayName ?? humanizeAssetId(entry.id),
      shortDescription: tuning?.shortDescription ?? entry.intendedUsage,
      category: resolvedCategory,
      ...(surfaceType ? { surfaceType } : {}),
      compatibleCategories,
      isDefault: entry.isDefault,
      ...(tuning?.isCompoundSet ? { isCompoundSet: true } : {}),
      ...(tuning?.runtimeCropPart
        ? { runtimeCropPart: tuning.runtimeCropPart }
        : {}),
      ...(tuning?.windowMountStyle
        ? { windowMountStyle: tuning.windowMountStyle }
        : {}),
      ...(tuning?.shadowKind ? { shadowKind: tuning.shadowKind } : {}),
      price: entry.isDefault ? 0 : (tuning?.price ?? 55),
      publicUrl: entry.publicUrl,
      sourceWidth: entry.width,
      sourceHeight: entry.height,
      ...(tuning?.scaleAdjust !== undefined
        ? { scaleAdjust: tuning.scaleAdjust }
        : {}),
      ...(tuning?.offsetY !== undefined ? { offsetY: tuning.offsetY } : {}),
    });

    // Derive standalone default Oak Bistro Chair non-destructively from furniture_bistro_default
    if (entry.id === 'furniture_bistro_default') {
      items.push({
        id: 'furniture_bistro_chair_default',
        manifestAssetId: entry.id,
        displayName: 'Classic Oak Bistro Chair',
        shortDescription: 'Original warm turned-oak Maple Row dining chair.',
        category: 'chairs',
        compatibleCategories: ['chairs'],
        isDefault: true,
        runtimeCropPart: 'bistro_chair',
        shadowKind: 'chair',
        price: 0,
        publicUrl: entry.publicUrl,
        sourceWidth: entry.width,
        sourceHeight: entry.height,
        scaleAdjust: 1.0,
      });
    }
  }

  return {
    structuralAssets,
    items,
    manifestAssetCount: MANIFEST.totalAssets,
  };
}

function inferCategoryFromManifestEntry(
  entry: ManifestAssetEntry,
  tuning?: ItemTuning,
): CustomizationCategoryId {
  if (tuning?.category) return tuning.category;
  if (entry.category === 'materials') {
    if (entry.subcategory === 'walls') return 'walls';
    if (entry.subcategory === 'flooring') return 'flooring';
    return 'counter';
  }
  if (entry.category === 'architecture' && entry.subcategory === 'counter') {
    return 'counter';
  }
  if (entry.category === 'furniture') {
    if (entry.subcategory === 'chairs') return 'chairs';
    if (entry.subcategory === 'benches') return 'benches';
    return 'tables';
  }
  if (entry.category === 'lighting') {
    return entry.subcategory === 'wall' ? 'wall_lights' : 'ceiling_lights';
  }
  if (entry.category === 'plants') return 'plants';
  if (entry.category === 'windows') return 'windows';
  if (entry.category === 'decorations') {
    if (entry.subcategory === 'floor') return 'floor_decor';
    if (entry.subcategory === 'seasonal') return 'seasonal';
    return 'wall_decor';
  }
  return 'wall_decor';
}

function inferSurfaceType(
  category: CustomizationCategoryId,
): CustomizationSurfaceType | undefined {
  if (category === 'walls') return 'wall';
  if (category === 'flooring') return 'floor';
  if (category === 'counter') return 'counter';
  return undefined;
}

function humanizeAssetId(id: string): string {
  return id
    .replace(/^(interior_|counter_finish_|furniture_|lighting_|plant_|deco_|window_|wall_|rug_)/, '')
    .split('_')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

const BUILT = buildCatalogFromManifest();

export const MANIFEST_TOTAL_ASSETS = BUILT.manifestAssetCount;
export const STRUCTURAL_RESTAURANT_ASSETS = BUILT.structuralAssets;
export const RESTAURANT_CATALOG: readonly CustomizationItemDef[] = BUILT.items;

export const RESTAURANT_CATALOG_BY_ID: Readonly<
  Record<string, CustomizationItemDef>
> = Object.fromEntries(
  RESTAURANT_CATALOG.map((item) => [item.id, item]),
);

export const STRUCTURAL_SHELL_ASSET = STRUCTURAL_RESTAURANT_ASSETS.find(
  (a) => a.role === 'interior_shell',
)!;

export const STRUCTURAL_GLASS_SHEEN_ASSET = STRUCTURAL_RESTAURANT_ASSETS.find(
  (a) => a.role === 'window_glass_sheen',
)!;

export const DEFAULT_SURFACE_ITEMS: Readonly<
  Record<CustomizationSurfaceType, string>
> = {
  wall: 'interior_wall_cream_plaster',
  floor: 'interior_floor_checkered_sage',
  counter: 'counter_slab_oak_default',
};

export function getCatalogItemsForCategory(
  category: CustomizationCategoryId,
): readonly CustomizationItemDef[] {
  const list = RESTAURANT_CATALOG.filter((item) => {
    if (item.category === category) return true;
    if (
      !CUSTOMIZATION_CATEGORY_BY_ID[category].isSurface &&
      item.compatibleCategories.includes(category as AnchorCategoryId)
    ) {
      return true;
    }
    return false;
  });
  return [...list].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return a.price - b.price || a.displayName.localeCompare(b.displayName);
  });
}

export function getDefaultOwnedCustomizationIds(): readonly string[] {
  return RESTAURANT_CATALOG.filter((item) => item.isDefault).map((i) => i.id);
}

export function getCatalogItemById(id: string): CustomizationItemDef | null {
  return RESTAURANT_CATALOG_BY_ID[id] ?? null;
}

export function getManifestReferencedAssetIds(): readonly string[] {
  const ids = new Set<string>();
  for (const s of STRUCTURAL_RESTAURANT_ASSETS) ids.add(s.id);
  for (const item of RESTAURANT_CATALOG) ids.add(item.manifestAssetId);
  return Array.from(ids);
}
