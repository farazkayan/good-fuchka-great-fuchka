/**
 * Pure data-driven Material Catalog for the Maple Row Hybrid 2.5D/3D Renderer.
 *
 * Inspired by Minecraft's modular world pipeline: geometry is completely decoupled
 * from materials. Surfaces reference reusable `MaterialDefinition` records with
 * explicit albedo/normal/roughness maps, color-space contracts, UV repeat scales,
 * and padded atlas regions.
 *
 * Zero DOM or WebGL dependencies — 100% unit-testable under `node:test`.
 */

export type MaterialCategory =
  | 'wood'
  | 'plaster'
  | 'brick'
  | 'flooring'
  | 'counter'
  | 'metal';

export type MaterialWrapMode = 'repeat' | 'clamp';

export interface MaterialDefinition {
  readonly id: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly category: MaterialCategory;
  readonly swatchHex: string;
  readonly albedoUrl: string;
  readonly normalUrl?: string;
  readonly roughnessUrl?: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly normalScale: number;
  readonly repeatU: number;
  readonly repeatV: number;
  readonly wrapS: MaterialWrapMode;
  readonly wrapT: MaterialWrapMode;
  readonly colorTintHex?: string;
  readonly cabinetTintHex?: string;
  readonly resolution: number;
  readonly source: 'generated' | 'derived' | 'approved_existing';
}

export interface WoodArchitectureTheme {
  readonly id: string;
  readonly label: string;
  readonly swatchHex: string;
  readonly primaryWoodId: string;
  readonly darkWoodId: string;
  readonly wainscotingId: string;
  readonly primaryTintHex: string;
  readonly darkTintHex: string;
  readonly wainscotingTintHex: string;
}

export interface PaddedAtlasRegion {
  readonly id: string;
  readonly label: string;
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
  readonly gutterPx: number;
  readonly atlasSizePx: number;
}

const METAL_ATLAS_SIZE = 1024;
const METAL_ATLAS_GUTTER = 24;
const G = METAL_ATLAS_GUTTER / METAL_ATLAS_SIZE;

/**
 * 2x2 padded regions inside `metal_accents_atlas_albedo.png` (1024x1024).
 * 24px gutter around every quadrant guarantees zero mipmap/anisotropic UV bleed.
 */
export const METAL_ATLAS_REGIONS: Readonly<Record<string, PaddedAtlasRegion>> = {
  aged_brass: {
    id: 'aged_brass',
    label: 'Brushed Antique Brass',
    u0: G,
    v0: 0.5 + G,
    u1: 0.5 - G,
    v1: 1.0 - G,
    gutterPx: METAL_ATLAS_GUTTER,
    atlasSizePx: METAL_ATLAS_SIZE,
  },
  wrought_iron: {
    id: 'wrought_iron',
    label: 'Forged Wrought Iron',
    u0: 0.5 + G,
    v0: 0.5 + G,
    u1: 1.0 - G,
    v1: 1.0 - G,
    gutterPx: METAL_ATLAS_GUTTER,
    atlasSizePx: METAL_ATLAS_SIZE,
  },
  terracotta_clay: {
    id: 'terracotta_clay',
    label: 'Matte Terracotta Clay',
    u0: G,
    v0: G,
    u1: 0.5 - G,
    v1: 0.5 - G,
    gutterPx: METAL_ATLAS_GUTTER,
    atlasSizePx: METAL_ATLAS_SIZE,
  },
  cream_ceramic: {
    id: 'cream_ceramic',
    label: 'Glazed Ivory Ceramic',
    u0: 0.5 + G,
    v0: G,
    u1: 1.0 - G,
    v1: 0.5 - G,
    gutterPx: METAL_ATLAS_GUTTER,
    atlasSizePx: METAL_ATLAS_SIZE,
  },
} as const;

export const MATERIAL_DEFINITIONS: readonly MaterialDefinition[] = [
  // =========================================================================
  // ARCHITECTURAL TIMBER & WAINSCOTING (Generated + Derived Painterly Sets)
  // =========================================================================
  {
    id: 'wood_aged_oak',
    name: 'Aged Oak Timber',
    shortLabel: 'Aged Oak',
    category: 'wood',
    swatchHex: '#B67F4A',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_roughness.png',
    roughness: 0.72,
    metalness: 0.02,
    normalScale: 0.58,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#F7EDE2',
    resolution: 1024,
    source: 'generated',
  },
  {
    id: 'wood_dark_walnut',
    name: 'Roasted Dark Walnut',
    shortLabel: 'Dark Walnut',
    category: 'wood',
    swatchHex: '#593A28',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_dark_walnut_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_dark_walnut_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_dark_walnut_roughness.png',
    roughness: 0.68,
    metalness: 0.02,
    normalScale: 0.62,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#F4EAE0',
    resolution: 1024,
    source: 'generated',
  },
  {
    id: 'wood_honey_oak',
    name: 'Sunlit Honey Oak',
    shortLabel: 'Honey Oak',
    category: 'wood',
    swatchHex: '#C99259',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_honey_oak_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_roughness.png',
    roughness: 0.68,
    metalness: 0.02,
    normalScale: 0.52,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#FAF0E4',
    resolution: 1024,
    source: 'derived',
  },
  {
    id: 'wood_heritage_green',
    name: 'Heritage Sage Painted Timber',
    shortLabel: 'Heritage Green',
    category: 'wood',
    swatchHex: '#637C67',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_heritage_green_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_roughness.png',
    roughness: 0.66,
    metalness: 0.03,
    normalScale: 0.52,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#EFF3EC',
    resolution: 1024,
    source: 'derived',
  },
  {
    id: 'wood_shaker_wainscoting',
    name: 'Shaker Oak Wainscoting',
    shortLabel: 'Shaker Oak',
    category: 'wood',
    swatchHex: '#A57242',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_shaker_wainscoting_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_shaker_wainscoting_normal.png',
    roughnessUrl:
      '/assets/restaurant/materials/generated/wood/wood_shaker_wainscoting_roughness.png',
    roughness: 0.72,
    metalness: 0.02,
    normalScale: 0.66,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'clamp',
    colorTintHex: '#F7EDE2',
    resolution: 1024,
    source: 'derived',
  },
  {
    id: 'wood_carved_wainscoting',
    name: 'Carved Heritage Wainscoting',
    shortLabel: 'Carved Heritage',
    category: 'wood',
    swatchHex: '#BA854B',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_carved_wainscoting_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_carved_wainscoting_normal.png',
    roughnessUrl:
      '/assets/restaurant/materials/generated/wood/wood_carved_wainscoting_roughness.png',
    roughness: 0.7,
    metalness: 0.03,
    normalScale: 0.74,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'clamp',
    colorTintHex: '#F4E8D9',
    resolution: 1024,
    source: 'generated',
  },

  // =========================================================================
  // WALL FINISHES (Generated Limewash & Heritage Brick + Existing Approved)
  // =========================================================================
  {
    id: 'plaster_aged_lime',
    name: 'Aged Limewash Plaster',
    shortLabel: 'Aged Limewash',
    category: 'plaster',
    swatchHex: '#F2E5CA',
    albedoUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.94,
    metalness: 0.0,
    normalScale: 0.42,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'generated',
  },
  {
    id: 'brick_maple_heritage',
    name: 'Maple Heritage Brick',
    shortLabel: 'Heritage Brick',
    category: 'brick',
    swatchHex: '#C26E51',
    albedoUrl: '/assets/restaurant/materials/generated/brick/brick_maple_heritage_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/brick/brick_maple_heritage_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/brick/brick_maple_heritage_roughness.png',
    roughness: 0.93,
    metalness: 0.0,
    normalScale: 0.85,
    repeatU: 1.15,
    repeatV: 1.15,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'generated',
  },
  {
    id: 'brick_painted_cream',
    name: 'Limewashed Cream Brick',
    shortLabel: 'Cream Brick',
    category: 'brick',
    swatchHex: '#DFD2BC',
    albedoUrl: '/assets/restaurant/materials/generated/brick/brick_painted_cream_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/brick/brick_maple_heritage_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/brick/brick_maple_heritage_roughness.png',
    roughness: 0.94,
    metalness: 0.0,
    normalScale: 0.72,
    repeatU: 1.15,
    repeatV: 1.15,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'derived',
  },
  {
    id: 'plaster_warm_terracotta',
    name: 'Terracotta Limewash',
    shortLabel: 'Terracotta Wash',
    category: 'plaster',
    swatchHex: '#D59877',
    albedoUrl: '/assets/restaurant/materials/generated/plaster/plaster_warm_terracotta_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.93,
    metalness: 0.0,
    normalScale: 0.42,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'derived',
  },
  {
    id: 'plaster_soft_sage',
    name: 'Soft Sage Limewash',
    shortLabel: 'Sage Wash',
    category: 'plaster',
    swatchHex: '#AEBEA8',
    albedoUrl: '/assets/restaurant/materials/generated/plaster/plaster_soft_sage_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.93,
    metalness: 0.0,
    normalScale: 0.42,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'derived',
  },
  {
    id: 'interior_wall_cream_plaster',
    name: 'Warm Cream Plaster',
    shortLabel: 'Cream Plaster',
    category: 'plaster',
    swatchHex: '#E8D9C1',
    albedoUrl: '/assets/restaurant/materials/walls/interior_wall_cream_plaster.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.92,
    metalness: 0.0,
    normalScale: 0.34,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_wall_apricot_limewash',
    name: 'Apricot Limewash',
    shortLabel: 'Apricot Wash',
    category: 'plaster',
    swatchHex: '#DFAC8E',
    albedoUrl: '/assets/restaurant/materials/walls/interior_wall_apricot_limewash.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.93,
    metalness: 0.0,
    normalScale: 0.38,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_wall_dusty_blue_beadboard',
    name: 'Dusty Blue Beadboard',
    shortLabel: 'Blue Beadboard',
    category: 'plaster',
    swatchHex: '#7D98A9',
    albedoUrl: '/assets/restaurant/materials/walls/interior_wall_dusty_blue_beadboard.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_roughness.png',
    roughness: 0.78,
    metalness: 0.02,
    normalScale: 0.3,
    repeatU: 1.15,
    repeatV: 1.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_wall_sage_botanical',
    name: 'Sage Botanical Wallpaper',
    shortLabel: 'Sage Botanical',
    category: 'plaster',
    swatchHex: '#94A88B',
    albedoUrl: '/assets/restaurant/materials/walls/interior_wall_sage_botanical.jpg',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.89,
    metalness: 0.0,
    normalScale: 0.2,
    repeatU: 1.1,
    repeatV: 1.1,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_wall_terracotta_floral',
    name: 'Terracotta Floral Wallpaper',
    shortLabel: 'Terracotta Floral',
    category: 'plaster',
    swatchHex: '#C67B5C',
    albedoUrl: '/assets/restaurant/materials/walls/interior_wall_terracotta_floral.jpg',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.89,
    metalness: 0.0,
    normalScale: 0.2,
    repeatU: 1.1,
    repeatV: 1.1,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },

  // =========================================================================
  // FLOORING MATERIALS (Flagship Artisan Quarry Tile + Existing Approved)
  // =========================================================================
  {
    id: 'floor_warm_quarry_tile',
    name: 'Artisan Quarry Tile',
    shortLabel: 'Artisan Quarry',
    category: 'flooring',
    swatchHex: '#C98963',
    albedoUrl: '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_normal.png',
    roughnessUrl:
      '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_roughness.png',
    roughness: 0.62,
    metalness: 0.02,
    normalScale: 0.68,
    repeatU: 3.4,
    repeatV: 3.0,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'generated',
  },
  {
    id: 'interior_floor_checkered_sage',
    name: 'Sage Checkered Tile',
    shortLabel: 'Sage Checkered',
    category: 'flooring',
    swatchHex: '#A6B49B',
    albedoUrl: '/assets/restaurant/materials/flooring/interior_floor_checkered_sage.jpg',
    normalUrl: '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_normal.png',
    roughnessUrl:
      '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_roughness.png',
    roughness: 0.56,
    metalness: 0.02,
    normalScale: 0.32,
    repeatU: 4.4,
    repeatV: 3.9,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_floor_honey_oak_herringbone',
    name: 'Honey Oak Herringbone',
    shortLabel: 'Oak Herringbone',
    category: 'flooring',
    swatchHex: '#C89863',
    albedoUrl: '/assets/restaurant/materials/flooring/interior_floor_honey_oak_herringbone.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_roughness.png',
    roughness: 0.54,
    metalness: 0.02,
    normalScale: 0.34,
    repeatU: 3.8,
    repeatV: 3.4,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_floor_terracotta_quarry',
    name: 'Terracotta Quarry Tile',
    shortLabel: 'Terracotta Tile',
    category: 'flooring',
    swatchHex: '#B96A4B',
    albedoUrl: '/assets/restaurant/materials/flooring/interior_floor_terracotta_quarry.jpg',
    normalUrl: '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_normal.png',
    roughnessUrl:
      '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_roughness.png',
    roughness: 0.84,
    metalness: 0.0,
    normalScale: 0.45,
    repeatU: 4.4,
    repeatV: 3.9,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_floor_charcoal_slate',
    name: 'Charcoal Slate Tile',
    shortLabel: 'Charcoal Slate',
    category: 'flooring',
    swatchHex: '#52575E',
    albedoUrl: '/assets/restaurant/materials/flooring/interior_floor_charcoal_slate.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_roughness.png',
    roughness: 0.84,
    metalness: 0.02,
    normalScale: 0.42,
    repeatU: 4.2,
    repeatV: 3.8,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'interior_floor_blue_encaustic',
    name: 'Indigo Encaustic Tile',
    shortLabel: 'Indigo Encaustic',
    category: 'flooring',
    swatchHex: '#5A789B',
    albedoUrl: '/assets/restaurant/materials/flooring/interior_floor_blue_encaustic.jpg',
    normalUrl: '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_normal.png',
    roughnessUrl:
      '/assets/restaurant/materials/generated/flooring/floor_warm_quarry_tile_roughness.png',
    roughness: 0.62,
    metalness: 0.01,
    normalScale: 0.36,
    repeatU: 4.6,
    repeatV: 4.1,
    wrapS: 'repeat',
    wrapT: 'repeat',
    resolution: 1024,
    source: 'approved_existing',
  },

  // =========================================================================
  // COUNTER SLAB FINISHES
  // =========================================================================
  {
    id: 'counter_slab_oak_default',
    name: 'Warm Oak Counter',
    shortLabel: 'Warm Oak',
    category: 'counter',
    swatchHex: '#C58A4F',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_aged_oak_roughness.png',
    roughness: 0.56,
    metalness: 0.02,
    normalScale: 0.42,
    repeatU: 3.8,
    repeatV: 0.85,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#F3E3D0',
    cabinetTintHex: '#D8B188',
    resolution: 1024,
    source: 'generated',
  },
  {
    id: 'counter_finish_smoked_walnut',
    name: 'Smoked Walnut Slab',
    shortLabel: 'Smoked Walnut',
    category: 'counter',
    swatchHex: '#6E4B35',
    albedoUrl: '/assets/restaurant/materials/generated/wood/wood_dark_walnut_albedo.jpg',
    normalUrl: '/assets/restaurant/materials/generated/wood/wood_dark_walnut_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/wood/wood_dark_walnut_roughness.png',
    roughness: 0.5,
    metalness: 0.03,
    normalScale: 0.45,
    repeatU: 3.8,
    repeatV: 0.85,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#EEDFD0',
    cabinetTintHex: '#9C7A5F',
    resolution: 1024,
    source: 'generated',
  },
  {
    id: 'counter_finish_forest_green',
    name: 'Heritage Green Enamel',
    shortLabel: 'Heritage Green',
    category: 'counter',
    swatchHex: '#3F634D',
    albedoUrl: '/assets/restaurant/materials/counters/counter_finish_forest_green.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughness: 0.42,
    metalness: 0.04,
    normalScale: 0.18,
    repeatU: 3.2,
    repeatV: 0.72,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#FFFFFF',
    cabinetTintHex: '#849A87',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'counter_finish_ivory_marble',
    name: 'Veined Ivory Marble',
    shortLabel: 'Ivory Marble',
    category: 'counter',
    swatchHex: '#EDE6DA',
    albedoUrl: '/assets/restaurant/materials/counters/counter_finish_ivory_marble.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughness: 0.28,
    metalness: 0.04,
    normalScale: 0.12,
    repeatU: 2.6,
    repeatV: 0.68,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#F7F3EC',
    cabinetTintHex: '#DFCDB8',
    resolution: 1024,
    source: 'approved_existing',
  },
  {
    id: 'counter_finish_charcoal_soapstone',
    name: 'Charcoal Soapstone',
    shortLabel: 'Soapstone',
    category: 'counter',
    swatchHex: '#42464B',
    albedoUrl: '/assets/restaurant/materials/counters/counter_finish_charcoal_soapstone.jpg',
    normalUrl: '/assets/restaurant/materials/generated/plaster/plaster_aged_lime_normal.png',
    roughness: 0.8,
    metalness: 0.02,
    normalScale: 0.25,
    repeatU: 2.8,
    repeatV: 0.72,
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorTintHex: '#FFFFFF',
    cabinetTintHex: '#8D8680',
    resolution: 1024,
    source: 'approved_existing',
  },

  // =========================================================================
  // METAL & CERAMIC ACCENTS ATLAS (Padded 2x2 Atlas)
  // =========================================================================
  {
    id: 'metal_accents_atlas',
    name: 'Painterly Metal & Ceramic Atlas',
    shortLabel: 'Metal Atlas',
    category: 'metal',
    swatchHex: '#C99C4E',
    albedoUrl: '/assets/restaurant/materials/generated/metal/metal_accents_atlas_albedo.png',
    normalUrl: '/assets/restaurant/materials/generated/metal/metal_accents_atlas_normal.png',
    roughnessUrl: '/assets/restaurant/materials/generated/metal/metal_accents_atlas_roughness.png',
    roughness: 0.42,
    metalness: 0.78,
    normalScale: 0.35,
    repeatU: 1.0,
    repeatV: 1.0,
    wrapS: 'clamp',
    wrapT: 'clamp',
    resolution: 1024,
    source: 'derived',
  },
] as const;

export const MATERIAL_BY_ID: ReadonlyMap<string, MaterialDefinition> = new Map(
  MATERIAL_DEFINITIONS.map((def) => [def.id, def]),
);

export const WALL_MATERIAL_LIST: readonly MaterialDefinition[] = MATERIAL_DEFINITIONS.filter(
  (m) => m.category === 'plaster' || m.category === 'brick',
);

export const FLOOR_MATERIAL_LIST: readonly MaterialDefinition[] = MATERIAL_DEFINITIONS.filter(
  (m) => m.category === 'flooring',
);

export const COUNTER_MATERIAL_LIST: readonly MaterialDefinition[] = MATERIAL_DEFINITIONS.filter(
  (m) => m.category === 'counter',
);

export const WOOD_ARCHITECTURE_THEMES: readonly WoodArchitectureTheme[] = [
  {
    id: 'aged_oak',
    label: 'Warm Aged Oak',
    swatchHex: '#B67F4A',
    primaryWoodId: 'wood_aged_oak',
    darkWoodId: 'wood_dark_walnut',
    wainscotingId: 'wood_shaker_wainscoting',
    primaryTintHex: '#F7EDE0',
    darkTintHex: '#E8D8C8',
    wainscotingTintHex: '#F5E9DA',
  },
  {
    id: 'dark_walnut',
    label: 'Roasted Walnut',
    swatchHex: '#593A28',
    primaryWoodId: 'wood_dark_walnut',
    darkWoodId: 'wood_dark_walnut',
    wainscotingId: 'wood_shaker_wainscoting',
    primaryTintHex: '#F0E4D8',
    darkTintHex: '#CCBCAE',
    wainscotingTintHex: '#B5967E',
  },
  {
    id: 'heritage_green',
    label: 'Heritage Green Trim',
    swatchHex: '#637C67',
    primaryWoodId: 'wood_heritage_green',
    darkWoodId: 'wood_dark_walnut',
    wainscotingId: 'wood_shaker_wainscoting',
    primaryTintHex: '#EEF3EC',
    darkTintHex: '#DED2C4',
    wainscotingTintHex: '#A7BA9F',
  },
  {
    id: 'carved_heritage',
    label: 'Carved Honey Oak',
    swatchHex: '#C99259',
    primaryWoodId: 'wood_honey_oak',
    darkWoodId: 'wood_aged_oak',
    wainscotingId: 'wood_carved_wainscoting',
    primaryTintHex: '#FAF0E2',
    darkTintHex: '#DFC7AE',
    wainscotingTintHex: '#F7EBD9',
  },
] as const;

export function getMaterialDefinition(id: string): MaterialDefinition {
  const found = MATERIAL_BY_ID.get(id);
  if (!found) {
    throw new Error(`Unknown material definition id: "${id}"`);
  }
  return found;
}

/**
 * Estimates uncompressed GPU RGBA8 texture memory in bytes (including ~33% mipmap chain).
 */
export function estimateTextureMemoryBytes(
  width: number,
  height: number,
  hasMipmaps = true,
): number {
  const base = Math.max(1, width) * Math.max(1, height) * 4;
  return hasMipmaps ? Math.round(base * 1.3333) : base;
}
