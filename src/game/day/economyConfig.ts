import type { GardenCropId } from '../garden/gardenTypes';
import type { PatienceTier } from '../patience/patienceConfig';
import type { PlateState } from '../prep/prepState';
import type { FuchkaOrderSpec } from '../prep/recipes';
import type {
  DecorationId,
  EquipmentId,
  HelperId,
  PlayableIngredientId,
  UpgradeId,
} from '../shop/shopTypes';

/**
 * Fixed-point paisa helpers (1 Taka = 100 paisa) so currency arithmetic across
 * HUD, kitchen, shop, garden, MyPad rewards, and receipts never drifts.
 */
export function toPaisa(taka: number): number {
  if (!Number.isFinite(taka)) return 0;
  return Math.round(taka * 100);
}

export function fromPaisa(paisa: number): number {
  if (!Number.isFinite(paisa)) return 0;
  return Math.round(paisa) / 100;
}

export function roundTaka(value: number): number {
  return fromPaisa(toPaisa(value));
}

export type SpecialtyAddonIngredientId =
  | 'bhaja_masala'
  | 'black_salt'
  | 'boiled_egg'
  | 'mustard_oil'
  | 'lime'
  | 'fresh_mint'
  | 'khejur_gur'
  | 'naga_chili'
  | 'sev_bhujia'
  | 'crisp_cucumber';

/**
 * Central Menu Pricing Configuration (Task 016).
 * Single source of truth for Classic Fuchka, Doi Fuchka, specialty add-ons,
 * and extra pour surcharges. Both dishes maintain healthy, comparable margins
 * so neither dish invalidates the other.
 */
export const MENU_PRICING_CONFIG = {
  classicBaseByPieces: {
    3: 5.5,
    4: 6.5,
    5: 7.5,
    6: 8.5,
  } as Readonly<Record<3 | 4 | 5 | 6, number>>,
  doiBaseByPieces: {
    3: 7.5,
    4: 8.5,
    5: 9.5,
    6: 10.5,
  } as Readonly<Record<3 | 4 | 5 | 6, number>>,
  extraTokSurcharge: 0.5,
  extraDoiSurcharge: 0.6,
  extraChutneySurcharge: 0.4,
  spicyDoiCraftBonus: 0.5,
  specialtyAddonBonuses: {
    bhaja_masala: 1.0,
    black_salt: 0.85,
    boiled_egg: 1.5,
    mustard_oil: 1.15,
    lime: 1.0,
    fresh_mint: 1.1,
    khejur_gur: 1.3,
    naga_chili: 1.65,
    sev_bhujia: 1.15,
    crisp_cucumber: 1.0,
  } as Readonly<Record<SpecialtyAddonIngredientId, number>>,
} as const;

/**
 * Central Ingredient Usage Costs (Task 014 + Task 016 calibration).
 * Calibrated against menu prices so:
 * - Classic 6pc (medium, regular tok): ~৳4.92 gross vs ৳8.50 menu (~42% dish margin)
 * - Doi Fuchka 6pc (medium, regular doi/chutney): ~৳5.31 gross vs ৳10.50 menu (~49% dish margin)
 * - Every specialty add-on nets a fair positive margin (+৳0.43 to +৳0.85).
 */
export const REBALANCED_INGREDIENT_COSTS = {
  shell: 0.22,
  aloo_chola: 0.28,
  onion: 0.09,
  cilantro: 0.09,
  chili: 0.09,
  tok_pour: 0.3,
  bhaja_masala: 0.08,
  black_salt: 0.07,
  boiled_egg: 0.16,
  mustard_oil: 0.11,
  lime: 0.32,
  fresh_mint: 0.35,
  khejur_gur: 0.45,
  naga_chili: 0.15,
  sweet_yogurt: 0.95,
  tamarind_chutney: 0.55,
  sev_bhujia: 0.42,
  crisp_cucumber: 0.36,
} as const;

/**
 * Central Tip Economy Configuration (Task 016).
 * Tips feel rewarding for accurate, attentive service without creating runaway multipliers.
 */
export const TIP_ECONOMY_CONFIG = {
  classicPerfectBaseTip: {
    3: 1.15,
    4: 1.15,
    5: 1.35,
    6: 1.55,
  } as Readonly<Record<3 | 4 | 5 | 6, number>>,
  doiPerfectBaseTip: {
    3: 1.35,
    4: 1.35,
    5: 1.55,
    6: 1.75,
  } as Readonly<Record<3 | 4 | 5 | 6, number>>,
  goodOrderBaseTip: 0.45,
  /** Maximum tip as a proportion of billed order menu price so stacked multipliers stay bounded. */
  maxTipPercentOfMenuPrice: 0.28,
} as const;

/**
 * Central Shop Pricing Configuration (Task 016).
 * Calibrated via the 60-day economy simulator against actual net daily profit:
 * - Early game (Days 1–4): ~৳25–৳42/day net profit
 * - Mid game (Days 5–14): ~৳45–৳78/day net profit
 * - Late game (Days 15–60): ~৳75–৳125/day net profit
 *
 * Pacing targets:
 * - Small early improvement: ~1–2 days (৳45–৳85)
 * - Standard upgrade / ingredient: ~2–4 days (৳85–৳190)
 * - Significant helper / tier 2 upgrade: ~4–7 days (৳195–৳340)
 * - Major long-term capstone upgrade: ~7–12 days (৳360–৳540)
 */
export const INGREDIENT_UNLOCK_PRICES: Readonly<
  Partial<Record<PlayableIngredientId, number>>
> = {
  bhaja_masala: 28,
  black_salt: 34,
  boiled_egg: 52,
  mustard_oil: 58,
  lime: 64,
  fresh_mint: 70,
  khejur_gur: 82,
  naga_chili: 96,
  sweet_yogurt: 110,
  tamarind_chutney: 0,
  sev_bhujia: 66,
  crisp_cucumber: 60,
};

/**
 * Individual Preparation Helper prices weighted by usage frequency, dish scope,
 * and preparation time saved.
 */
export const HELPER_UNLOCK_PRICES: Readonly<Record<HelperId, number>> = {
  aloo_chola_helper: 175,
  shell_prep_helper: 145,
  onion_helper: 85,
  cilantro_helper: 85,
  chili_helper: 95,
  tok_pour_helper: 135,
  boiled_egg_helper: 110,
  doi_application_helper: 155,
  sev_bhujia_helper: 100,
  crisp_cucumber_helper: 90,
};

/**
 * Restaurant & Tool Upgrade tier prices & calibrated progression curves.
 * Multi-tier upgrades reflect their cumulative long-term revenue/cost value.
 */
export const UPGRADE_TIER_PRICES: Readonly<Record<UpgradeId, readonly number[]>> = {
  extended_hours: [75, 165, 310],
  customer_service: [48, 115, 225],
  ingredient_storage: [45, 110, 215],
  prep_station: [75, 160],
  serving_counter: [65, 150],
  customer_capacity: [85, 195],
  filling_dispenser: [80, 175],
};

/**
 * Calibrated upgrade gameplay modifiers so stacking upgrades feels worthwhile
 * without creating an uncontrolled exponential income loop.
 */
export const UPGRADE_MODIFIER_TABLES = {
  /** Extended Hours adds +60 min per level (preserved contract: 10 PM, 11 PM, 12 AM). */
  extraShiftMinutesPerLevel: 60,
  patienceDecay: [1.0, 0.9, 0.81, 0.72] as const,
  /** Cooler reduces per-use ingredient cost cleanly (8% / 15% / 22% — keeps costs relevant). */
  ingredientStorageCost: [1.0, 0.92, 0.85, 0.78] as const,
  /** Filling scoop lowers aloo & chola waste cleanly (10% / 18%). */
  fillingScoopCost: [1.0, 0.9, 0.82] as const,
  /** Filling scoop adds a modest artisan craft bonus (+৳0.30 / +৳0.60 per filled plate). */
  fillingScoopCraftBonus: [0, 0.3, 0.6] as const,
  prepSnapRadiusPx: [74, 92, 108] as const,
  prepSpeedMultiplier: [1.0, 0.86, 0.75] as const,
  /** Serving Counter Polish adds +8% / +15% tips. */
  servingCounterTipBonus: [0, 0.08, 0.15] as const,
  servingCounterHandoffPx: [0, 34, 64] as const,
  /** Extra Seating gently shortens doorway pauses (0.86x / 0.74x) without runaway volume. */
  doorwayTurnaround: [1.0, 0.86, 0.74] as const,
  foodieSpawnBonus: [0, 0.16, 0.3] as const,
} as const;

export const EQUIPMENT_REPAIR_PRICES: Readonly<Record<EquipmentId, number>> = {
  ingredient_cooler: 16,
  prep_station_unit: 18,
  serving_counter_unit: 17,
};

export const DECORATION_PRICES: Readonly<Record<DecorationId, number>> = {
  interior_default: 0,
  interior_rickshaw_frame: 40,
  interior_marigold_garland: 52,
  interior_forest_tile: 78,
  interior_botanical_print: 102,
  counter_default: 0,
  counter_brass_tip_jar: 36,
  counter_jamdani_runner: 46,
  counter_forest_runner: 70,
  counter_slate_runner: 92,
  kitchen_default: 0,
  kitchen_terracotta_mat: 42,
  kitchen_brass_tok_pot: 58,
  kitchen_forest_mat: 76,
  kitchen_slate_mat: 98,
  exterior_default: 0,
  exterior_warm_lanterns: 48,
  exterior_brass_globes: 74,
  exterior_rain_planters: 108,
  tabletop_default: 0,
  tabletop_flower_vase: 32,
  tabletop_brass_thali: 54,
  tabletop_potted_herbs: 66,
  tabletop_table_candles: 88,
};

/**
 * Kitchen Garden calibrated economics (Task 016).
 * Each seed pack yields ~1.8x–2.1x its Taka cost in free kitchen portions over 1–3 days,
 * making gardening genuinely rewarding without eliminating regular ingredient costs.
 */
export const GARDEN_ECONOMY_CONFIG = {
  bedExpansionCosts: {
    3: 95,
    4: 165,
  } as Readonly<Record<3 | 4, number>>,
  crops: {
    cilantro: { seedPackPrice: 2.2, seedsPerPack: 2, growthDays: 1, harvestYield: 30 },
    chili: { seedPackPrice: 2.5, seedsPerPack: 2, growthDays: 2, harvestYield: 36 },
    onion: { seedPackPrice: 2.6, seedsPerPack: 2, growthDays: 2, harvestYield: 38 },
    fresh_mint: { seedPackPrice: 3.6, seedsPerPack: 2, growthDays: 1, harvestYield: 14 },
    lime: { seedPackPrice: 4.0, seedsPerPack: 2, growthDays: 3, harvestYield: 16 },
    crisp_cucumber: { seedPackPrice: 3.8, seedsPerPack: 2, growthDays: 2, harvestYield: 14 },
  } as Readonly<
    Record<
      GardenCropId,
      {
        readonly seedPackPrice: number;
        readonly seedsPerPack: number;
        readonly growthDays: number;
        readonly harvestYield: number;
      }
    >
  >,
} as const;

export const DAILY_GOAL_REWARDS: Readonly<Record<string, number>> = {
  goal_serve_3: 2.5,
  goal_perfect_2: 3.0,
  goal_tips_5: 3.0,
  goal_sales_24: 3.5,
  goal_success_4: 3.5,
  goal_perfect_3: 4.0,
  goal_tips_8: 4.5,
  goal_sales_36: 5.0,
  goal_returning_2: 3.5,
  goal_customised_2: 4.0,
};

export const ACHIEVEMENT_REWARDS: Readonly<Record<string, number>> = {
  ach_first_shift: 8,
  ach_5_days: 18,
  ach_10_days: 35,
  ach_meet_4: 8,
  ach_meet_8: 16,
  ach_tips_25: 15,
  ach_orders_10: 10,
  ach_perfect_5: 12,
  ach_perfect_20: 28,
  ach_doi_first: 12,
  ach_doi_perfect_5: 22,
  ach_revenue_100: 14,
  ach_upgrade_3: 18,
  ach_decor_8: 20,
  ach_doi_served_15: 26,
  ach_regulars_10: 14,
};

export interface DeliveredMenuAddons {
  readonly extraTokDelivered: boolean;
  readonly extraDoiDelivered: boolean;
  readonly extraChutneyDelivered: boolean;
  readonly bhajaMasalaDelivered: boolean;
  readonly blackSaltDelivered: boolean;
  readonly boiledEggDelivered: boolean;
  readonly mustardOilDelivered: boolean;
  readonly limeDelivered: boolean;
  readonly freshMintDelivered: boolean;
  readonly khejurGurDelivered: boolean;
  readonly nagaChiliDelivered: boolean;
  readonly sevDelivered: boolean;
  readonly cucumberDelivered: boolean;
  readonly spicyDoiDelivered: boolean;
}

/**
 * Inspects a prepared plate against the customer's order spec to determine which
 * optional add-ons and extra pours were actually delivered on the plate.
 * Guarantees customers are NEVER charged for an addition they did not receive.
 */
export function inspectDeliveredMenuAddons(
  plate: PlateState,
  spec: FuchkaOrderSpec,
): DeliveredMenuAddons {
  const filledShells = plate.slots.filter((slot) => slot.stage === 'filled');
  const hasFilled = filledShells.length > 0;
  const isDoiOrder = spec.dish === 'doi_fuchka';

  if (isDoiOrder) {
    const toppings = plate.platterToppings ?? {};
    return {
      extraTokDelivered: false,
      extraDoiDelivered: spec.doiLevel === 'extra' && (plate.doiLevel ?? 0) >= 2,
      extraChutneyDelivered:
        spec.chutneyLevel === 'extra' && (plate.chutneyLevel ?? 0) >= 2,
      bhajaMasalaDelivered:
        Boolean(spec.includeBhajaMasala) && Boolean(toppings.hasBhajaMasala),
      blackSaltDelivered:
        Boolean(spec.includeBlackSalt) && Boolean(toppings.hasBlackSalt),
      boiledEggDelivered: false,
      mustardOilDelivered: false,
      limeDelivered: false,
      freshMintDelivered: false,
      khejurGurDelivered: false,
      nagaChiliDelivered: false,
      sevDelivered: Boolean(spec.includeSev) && Boolean(toppings.hasSev),
      cucumberDelivered:
        Boolean(spec.includeCucumber) && Boolean(toppings.hasCucumber),
      spicyDoiDelivered:
        spec.spiceLevel === 'spicy' && (toppings.chiliLevel ?? 0) >= 2,
    };
  }

  const allFilledHave = (predicate: (slot: (typeof filledShells)[number]) => boolean) =>
    hasFilled && filledShells.every(predicate);

  const tokAdditions = plate.tokAdditions ?? {};

  return {
    extraTokDelivered: spec.tokLevel === 'extra' && plate.tokLevel >= 2,
    extraDoiDelivered: false,
    extraChutneyDelivered: false,
    bhajaMasalaDelivered:
      Boolean(spec.includeBhajaMasala) &&
      allFilledHave((slot) => Boolean(slot.hasBhajaMasala)),
    blackSaltDelivered:
      Boolean(spec.includeBlackSalt) &&
      allFilledHave((slot) => Boolean(slot.hasBlackSalt)),
    boiledEggDelivered:
      Boolean(spec.includeEgg) && allFilledHave((slot) => Boolean(slot.hasEgg)),
    mustardOilDelivered:
      Boolean(spec.includeMustardOil) &&
      allFilledHave((slot) => Boolean(slot.hasMustardOil)),
    limeDelivered:
      Boolean(spec.includeLime) && plate.tokLevel >= 1 && Boolean(tokAdditions.hasLime),
    freshMintDelivered:
      Boolean(spec.includeMint) && plate.tokLevel >= 1 && Boolean(tokAdditions.hasMint),
    khejurGurDelivered:
      Boolean(spec.includeKhejurGur) &&
      plate.tokLevel >= 1 &&
      Boolean(tokAdditions.hasKhejurGur),
    nagaChiliDelivered:
      Boolean(spec.includeNagaChili) &&
      allFilledHave((slot) => Boolean(slot.hasNagaChili)),
    sevDelivered: false,
    cucumberDelivered: false,
    spicyDoiDelivered: false,
  };
}

/**
 * Computes the authoritative billed menu price for a served order using fixed-point paisa.
 * - Each requested & delivered specialty add-on bonus is applied strictly ONCE.
 * - Customers are never billed for optional add-ons or extra pours omitted from the plate.
 */
export function calculateOrderMenuPrice(params: {
  readonly spec: FuchkaOrderSpec;
  readonly deliveredAddons: DeliveredMenuAddons;
  readonly fillingCraftBonus?: number;
}): number {
  const { spec, deliveredAddons, fillingCraftBonus = 0 } = params;
  const clampedPieces = (
    spec.pieceCount <= 3
      ? 3
      : spec.pieceCount === 4
        ? 4
        : spec.pieceCount === 5
          ? 5
          : 6
  ) as 3 | 4 | 5 | 6;

  const isDoi = spec.dish === 'doi_fuchka';
  let paisa = toPaisa(
    isDoi
      ? MENU_PRICING_CONFIG.doiBaseByPieces[clampedPieces]
      : MENU_PRICING_CONFIG.classicBaseByPieces[clampedPieces],
  );

  const bonuses = MENU_PRICING_CONFIG.specialtyAddonBonuses;
  if (deliveredAddons.extraTokDelivered) {
    paisa += toPaisa(MENU_PRICING_CONFIG.extraTokSurcharge);
  }
  if (deliveredAddons.extraDoiDelivered) {
    paisa += toPaisa(MENU_PRICING_CONFIG.extraDoiSurcharge);
  }
  if (deliveredAddons.extraChutneyDelivered) {
    paisa += toPaisa(MENU_PRICING_CONFIG.extraChutneySurcharge);
  }
  if (deliveredAddons.bhajaMasalaDelivered) paisa += toPaisa(bonuses.bhaja_masala);
  if (deliveredAddons.blackSaltDelivered) paisa += toPaisa(bonuses.black_salt);
  if (deliveredAddons.boiledEggDelivered) paisa += toPaisa(bonuses.boiled_egg);
  if (deliveredAddons.mustardOilDelivered) paisa += toPaisa(bonuses.mustard_oil);
  if (deliveredAddons.limeDelivered) paisa += toPaisa(bonuses.lime);
  if (deliveredAddons.freshMintDelivered) paisa += toPaisa(bonuses.fresh_mint);
  if (deliveredAddons.khejurGurDelivered) paisa += toPaisa(bonuses.khejur_gur);
  if (deliveredAddons.nagaChiliDelivered) paisa += toPaisa(bonuses.naga_chili);
  if (deliveredAddons.sevDelivered) paisa += toPaisa(bonuses.sev_bhujia);
  if (deliveredAddons.cucumberDelivered) paisa += toPaisa(bonuses.crisp_cucumber);
  if (deliveredAddons.spicyDoiDelivered) {
    paisa += toPaisa(MENU_PRICING_CONFIG.spicyDoiCraftBonus);
  }
  if (fillingCraftBonus > 0) {
    paisa += toPaisa(fillingCraftBonus);
  }

  return fromPaisa(paisa);
}

/**
 * Computes the authoritative, bounded customer tip for an evaluated order.
 */
export function calculateOrderTip(params: {
  readonly tier: 'perfect' | 'good' | 'needs_work';
  readonly spec: FuchkaOrderSpec;
  readonly menuPrice: number;
  readonly customerTipMultiplier: number;
  readonly fastServiceTipBonus: number;
  readonly tipUpgradeRatio: number;
  readonly patienceTier: PatienceTier;
  readonly patienceTipMultiplier: number;
}): number {
  if (params.tier === 'needs_work') {
    return 0;
  }

  const clampedPieces = (
    params.spec.pieceCount <= 3
      ? 3
      : params.spec.pieceCount === 4
        ? 4
        : params.spec.pieceCount === 5
          ? 5
          : 6
  ) as 3 | 4 | 5 | 6;

  const isDoi = params.spec.dish === 'doi_fuchka';
  const baseTip =
    params.tier === 'perfect'
      ? isDoi
        ? TIP_ECONOMY_CONFIG.doiPerfectBaseTip[clampedPieces]
        : TIP_ECONOMY_CONFIG.classicPerfectBaseTip[clampedPieces]
      : TIP_ECONOMY_CONFIG.goodOrderBaseTip;

  const fastFactor =
    params.tier === 'perfect' && params.patienceTier === 'happy'
      ? 1 + Math.max(0, params.fastServiceTipBonus)
      : 1;
  const upgradeFactor = Math.max(0.5, 1 + params.tipUpgradeRatio);
  const rawTip =
    baseTip *
    Math.max(0.5, params.customerTipMultiplier) *
    fastFactor *
    upgradeFactor *
    Math.max(0, params.patienceTipMultiplier);

  const maxTip = params.menuPrice * TIP_ECONOMY_CONFIG.maxTipPercentOfMenuPrice;
  return roundTaka(Math.min(rawTip, maxTip));
}
