import {
  formatTaka,
  roundCurrency,
  type IngredientExpenseType,
} from '../day/economy';
import type { PlayableIngredientId } from '../shop/shopTypes';
import {
  GARDEN_CROP_BY_ID,
  GARDEN_CROP_CATALOG,
  GARDEN_CROP_IDS,
  GARDEN_UNLOCK_DAY,
  INITIAL_GARDEN_BEDS,
  MAX_GARDEN_BEDS,
  expenseTypeToGardenCropId,
  getNextBedExpansion,
  isGardenCropId,
} from './gardenCatalog';
import type {
  GardenActionOutcome,
  GardenBedStage,
  GardenBedState,
  GardenCreditConsumptionResult,
  GardenCropDefinition,
  GardenCropId,
  GardenProgressState,
} from './gardenTypes';

function createZeroCropMap(): Record<GardenCropId, number> {
  return {
    cilantro: 0,
    chili: 0,
    onion: 0,
    fresh_mint: 0,
    lime: 0,
    crisp_cucumber: 0,
  };
}

export function createEmptyGardenBed(bedIndex: number): GardenBedState {
  return {
    bedIndex,
    cropId: null,
    daysGrown: 0,
    growthDays: 0,
    plantedDay: null,
  };
}

export function createInitialGardenState(dayNumber = 1): GardenProgressState {
  const safeDay = Math.max(1, Math.floor(dayNumber));
  const unlocked = safeDay >= GARDEN_UNLOCK_DAY;
  const beds: GardenBedState[] = [];
  for (let i = 0; i < MAX_GARDEN_BEDS; i += 1) {
    beds.push(createEmptyGardenBed(i));
  }

  return {
    unlocked,
    introSeen: false,
    unlockedBedCount: INITIAL_GARDEN_BEDS,
    beds,
    seedInventory: createZeroCropMap(),
    credits: createZeroCropMap(),
    totalHarvests: 0,
    totalCreditsEarned: 0,
    totalCreditsUsed: 0,
    totalTakaSaved: 0,
    lastFeedback: null,
  };
}

export function syncGardenUnlockForDay(
  garden: GardenProgressState,
  dayNumber: number,
): GardenProgressState {
  if (garden.unlocked || dayNumber < GARDEN_UNLOCK_DAY) {
    return garden;
  }
  return {
    ...garden,
    unlocked: true,
    lastFeedback: 'Kitchen Garden unlocked behind the shop!',
  };
}

export function markGardenIntroSeen(
  garden: GardenProgressState,
): GardenProgressState {
  if (garden.introSeen) {
    return garden;
  }
  return {
    ...garden,
    introSeen: true,
  };
}

export function isCropUnlockedInGarden(
  cropId: GardenCropId,
  unlockedIngredients: readonly PlayableIngredientId[],
): boolean {
  const def = GARDEN_CROP_BY_ID[cropId];
  if (def.starterCrop) {
    return true;
  }
  return unlockedIngredients.includes(def.ingredientId);
}

export function getAvailableGardenCrops(
  unlockedIngredients: readonly PlayableIngredientId[],
): readonly GardenCropDefinition[] {
  return GARDEN_CROP_CATALOG.filter((crop) =>
    isCropUnlockedInGarden(crop.id, unlockedIngredients),
  );
}

export function getGardenBedStage(bed: GardenBedState): GardenBedStage {
  if (!bed.cropId || bed.growthDays <= 0) {
    return 'empty';
  }
  if (bed.daysGrown >= bed.growthDays) {
    return 'ready';
  }
  if (bed.daysGrown === 0) {
    return 'planted';
  }
  return 'growing';
}

export function isGardenBedReady(bed: GardenBedState): boolean {
  return getGardenBedStage(bed) === 'ready';
}

export function getReadyHarvestCount(garden: GardenProgressState): number {
  if (!garden.unlocked) {
    return 0;
  }
  let ready = 0;
  for (let i = 0; i < garden.unlockedBedCount; i += 1) {
    const bed = garden.beds[i];
    if (bed && isGardenBedReady(bed)) {
      ready += 1;
    }
  }
  return ready;
}

export function getTotalGardenCredits(garden: GardenProgressState): number {
  let sum = 0;
  for (const id of GARDEN_CROP_IDS) {
    sum += Math.max(0, garden.credits[id] ?? 0);
  }
  return sum;
}

export function getGardenCreditsForExpense(
  garden: GardenProgressState,
  ingredient: IngredientExpenseType,
): number {
  const cropId = expenseTypeToGardenCropId(ingredient);
  if (!cropId) {
    return 0;
  }
  return Math.max(0, Math.floor(garden.credits[cropId] ?? 0));
}

export function purchaseSeedPack(
  money: number,
  garden: GardenProgressState,
  cropId: GardenCropId,
  unlockedIngredients: readonly PlayableIngredientId[],
): GardenActionOutcome {
  if (!garden.unlocked) {
    return {
      ok: false,
      money,
      garden,
      message: `Kitchen Garden unlocks on Day ${GARDEN_UNLOCK_DAY}.`,
    };
  }
  const crop = GARDEN_CROP_BY_ID[cropId];
  if (!isCropUnlockedInGarden(cropId, unlockedIngredients)) {
    return {
      ok: false,
      money,
      garden,
      message: `Unlock ${crop.cropName} in the Ingredient Shop first.`,
    };
  }
  if (money < crop.seedPackPrice) {
    return {
      ok: false,
      money,
      garden,
      message: `Need ${formatTaka(crop.seedPackPrice)} to buy ${crop.seedName}.`,
    };
  }

  const nextMoney = roundCurrency(money - crop.seedPackPrice);
  const nextSeeds = (garden.seedInventory[cropId] ?? 0) + crop.seedsPerPack;
  const message = `Bought ${crop.seedName} (+${crop.seedsPerPack} plantings) for ${formatTaka(crop.seedPackPrice)}.`;

  return {
    ok: true,
    money: nextMoney,
    garden: {
      ...garden,
      seedInventory: {
        ...garden.seedInventory,
        [cropId]: nextSeeds,
      },
      lastFeedback: message,
    },
    message,
  };
}

export function purchaseGardenBedExpansion(
  money: number,
  garden: GardenProgressState,
): GardenActionOutcome {
  if (!garden.unlocked) {
    return {
      ok: false,
      money,
      garden,
      message: `Kitchen Garden unlocks on Day ${GARDEN_UNLOCK_DAY}.`,
    };
  }
  const expansion = getNextBedExpansion(garden.unlockedBedCount);
  if (!expansion) {
    return {
      ok: false,
      money,
      garden,
      message: 'All courtyard garden beds are already built.',
    };
  }
  if (money < expansion.cost) {
    return {
      ok: false,
      money,
      garden,
      message: `Need ${formatTaka(expansion.cost)} to build the ${expansion.title}.`,
    };
  }

  const nextMoney = roundCurrency(money - expansion.cost);
  const message = `Built ${expansion.title} for ${formatTaka(expansion.cost)}!`;

  return {
    ok: true,
    money: nextMoney,
    garden: {
      ...garden,
      unlockedBedCount: expansion.targetBedCount,
      lastFeedback: message,
    },
    message,
  };
}

export function plantSeedInBed(
  garden: GardenProgressState,
  bedIndex: number,
  cropId: GardenCropId,
  unlockedIngredients: readonly PlayableIngredientId[],
  dayNumber: number,
): GardenActionOutcome {
  if (!garden.unlocked) {
    return {
      ok: false,
      money: 0,
      garden,
      message: `Kitchen Garden unlocks on Day ${GARDEN_UNLOCK_DAY}.`,
    };
  }
  if (bedIndex < 0 || bedIndex >= garden.unlockedBedCount) {
    return {
      ok: false,
      money: 0,
      garden,
      message: 'That garden bed is not unlocked yet.',
    };
  }
  const bed = garden.beds[bedIndex];
  if (!bed || bed.cropId !== null) {
    return {
      ok: false,
      money: 0,
      garden,
      message: 'This bed already has a crop growing.',
    };
  }
  const crop = GARDEN_CROP_BY_ID[cropId];
  if (!isCropUnlockedInGarden(cropId, unlockedIngredients)) {
    return {
      ok: false,
      money: 0,
      garden,
      message: `Unlock ${crop.cropName} in the Ingredient Shop before planting.`,
    };
  }
  const availableSeeds = garden.seedInventory[cropId] ?? 0;
  if (availableSeeds <= 0) {
    return {
      ok: false,
      money: 0,
      garden,
      message: `No ${crop.seedName} in pouch — buy a packet first.`,
    };
  }

  const nextBeds = garden.beds.map((entry, idx) =>
    idx === bedIndex
      ? {
          bedIndex,
          cropId,
          daysGrown: 0,
          growthDays: crop.growthDays,
          plantedDay: Math.max(1, Math.floor(dayNumber)),
        }
      : entry,
  );
  const dayWord = crop.growthDays === 1 ? '1 business day' : `${crop.growthDays} business days`;
  const message = `Planted ${crop.cropName} in Bed ${bedIndex + 1} (ready in ${dayWord}).`;

  return {
    ok: true,
    money: 0,
    garden: {
      ...garden,
      beds: nextBeds,
      seedInventory: {
        ...garden.seedInventory,
        [cropId]: Math.max(0, availableSeeds - 1),
      },
      lastFeedback: message,
    },
    message,
  };
}

/**
 * Advances all planted crops by exactly 1 in-game business day.
 * Strictly tied to business-day progression (never real-world wall-clock time).
 */
export function advanceGardenGrowthForNewDay(
  garden: GardenProgressState,
  nextDayNumber: number,
): GardenProgressState {
  const synced = syncGardenUnlockForDay(garden, nextDayNumber);
  if (!synced.unlocked) {
    return synced;
  }

  let newlyReadyCount = 0;
  const nextBeds = synced.beds.map((bed, idx) => {
    if (idx >= synced.unlockedBedCount || !bed.cropId || bed.growthDays <= 0) {
      return bed;
    }
    const wasReady = bed.daysGrown >= bed.growthDays;
    const nextDaysGrown = Math.min(bed.growthDays, bed.daysGrown + 1);
    if (!wasReady && nextDaysGrown >= bed.growthDays) {
      newlyReadyCount += 1;
    }
    return {
      ...bed,
      daysGrown: nextDaysGrown,
    };
  });

  const feedback =
    newlyReadyCount > 0
      ? newlyReadyCount === 1
        ? '1 garden crop is ready to harvest!'
        : `${newlyReadyCount} garden crops are ready to harvest!`
      : synced.lastFeedback;

  return {
    ...synced,
    beds: nextBeds,
    lastFeedback: feedback,
  };
}

export function harvestGardenBed(
  garden: GardenProgressState,
  bedIndex: number,
): GardenActionOutcome {
  if (!garden.unlocked) {
    return {
      ok: false,
      money: 0,
      garden,
      message: `Kitchen Garden unlocks on Day ${GARDEN_UNLOCK_DAY}.`,
    };
  }
  if (bedIndex < 0 || bedIndex >= garden.unlockedBedCount) {
    return {
      ok: false,
      money: 0,
      garden,
      message: 'That garden bed is locked.',
    };
  }
  const bed = garden.beds[bedIndex];
  if (!bed || !bed.cropId) {
    return {
      ok: false,
      money: 0,
      garden,
      message: 'Nothing is planted in this bed.',
    };
  }
  if (!isGardenBedReady(bed)) {
    const remaining = Math.max(1, bed.growthDays - bed.daysGrown);
    const crop = GARDEN_CROP_BY_ID[bed.cropId];
    return {
      ok: false,
      money: 0,
      garden,
      message: `${crop.cropName} needs ${remaining} more ${remaining === 1 ? 'day' : 'days'} to grow.`,
    };
  }

  const crop = GARDEN_CROP_BY_ID[bed.cropId];
  const yieldAmount = crop.harvestYield;
  const nextBeds = garden.beds.map((entry, idx) =>
    idx === bedIndex ? createEmptyGardenBed(bedIndex) : entry,
  );
  const nextCredits = (garden.credits[crop.id] ?? 0) + yieldAmount;
  const message = `Harvested ${crop.cropName}: +${yieldAmount} free kitchen portions!`;

  return {
    ok: true,
    money: 0,
    harvestedCropId: crop.id,
    harvestedYield: yieldAmount,
    garden: {
      ...garden,
      beds: nextBeds,
      credits: {
        ...garden.credits,
        [crop.id]: nextCredits,
      },
      totalHarvests: garden.totalHarvests + 1,
      totalCreditsEarned: garden.totalCreditsEarned + yieldAmount,
      lastFeedback: message,
    },
    message,
  };
}

/**
 * Automatically consumes harvested free-use garden portions before charging Taka.
 * Supports partial/split consumption (e.g., 5 portions needed, 3 free -> 3 free + 2 paid).
 * Never blocks usage when credits === 0; credits never become negative.
 */
export function consumeGardenCreditsForUsage(
  garden: GardenProgressState,
  ingredient: IngredientExpenseType,
  unitsRequested: number,
  effectiveUnitCost: number,
): GardenCreditConsumptionResult {
  const safeUnits =
    Number.isFinite(unitsRequested) && unitsRequested > 0
      ? Math.floor(unitsRequested)
      : 0;
  const safeUnitCost =
    Number.isFinite(effectiveUnitCost) && effectiveUnitCost >= 0
      ? roundCurrency(effectiveUnitCost)
      : 0;

  if (safeUnits <= 0) {
    return {
      garden,
      unitsRequested: 0,
      gardenUnitsUsed: 0,
      paidUnits: 0,
      grossCost: 0,
      savedCost: 0,
      chargedCost: 0,
    };
  }

  const grossCost = roundCurrency(safeUnitCost * safeUnits);
  const cropId = expenseTypeToGardenCropId(ingredient);
  if (!cropId) {
    return {
      garden,
      unitsRequested: safeUnits,
      gardenUnitsUsed: 0,
      paidUnits: safeUnits,
      grossCost,
      savedCost: 0,
      chargedCost: grossCost,
    };
  }

  const available = Math.max(0, Math.floor(garden.credits[cropId] ?? 0));
  if (available <= 0) {
    return {
      garden,
      unitsRequested: safeUnits,
      gardenUnitsUsed: 0,
      paidUnits: safeUnits,
      grossCost,
      savedCost: 0,
      chargedCost: grossCost,
    };
  }

  const gardenUnitsUsed = Math.min(available, safeUnits);
  const paidUnits = safeUnits - gardenUnitsUsed;
  const savedCost = roundCurrency(safeUnitCost * gardenUnitsUsed);
  const chargedCost = roundCurrency(grossCost - savedCost);

  const nextGarden: GardenProgressState = {
    ...garden,
    credits: {
      ...garden.credits,
      [cropId]: Math.max(0, available - gardenUnitsUsed),
    },
    totalCreditsUsed: garden.totalCreditsUsed + gardenUnitsUsed,
    totalTakaSaved: roundCurrency(garden.totalTakaSaved + savedCost),
  };

  return {
    garden: nextGarden,
    unitsRequested: safeUnits,
    gardenUnitsUsed,
    paidUnits,
    grossCost,
    savedCost,
    chargedCost,
  };
}

export function sanitizeGardenProgress(
  raw: unknown,
  dayNumber: number,
): GardenProgressState {
  const safeDay = Math.max(1, Math.floor(dayNumber));
  const defaults = createInitialGardenState(safeDay);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const parsed = raw as Partial<GardenProgressState>;
  const unlocked = Boolean(parsed.unlocked) || safeDay >= GARDEN_UNLOCK_DAY;
  const introSeen = Boolean(parsed.introSeen);
  const unlockedBedCount =
    typeof parsed.unlockedBedCount === 'number' &&
    Number.isFinite(parsed.unlockedBedCount)
      ? Math.max(
          INITIAL_GARDEN_BEDS,
          Math.min(MAX_GARDEN_BEDS, Math.floor(parsed.unlockedBedCount)),
        )
      : INITIAL_GARDEN_BEDS;

  const beds: GardenBedState[] = [];
  for (let i = 0; i < MAX_GARDEN_BEDS; i += 1) {
    const rawBed = Array.isArray(parsed.beds)
      ? (parsed.beds[i] as Partial<GardenBedState> | undefined)
      : undefined;
    if (rawBed && typeof rawBed === 'object' && isGardenCropId(rawBed.cropId)) {
      const def = GARDEN_CROP_BY_ID[rawBed.cropId];
      const growthDays =
        typeof rawBed.growthDays === 'number' &&
        Number.isFinite(rawBed.growthDays) &&
        rawBed.growthDays > 0
          ? Math.max(1, Math.floor(rawBed.growthDays))
          : def.growthDays;
      const daysGrown =
        typeof rawBed.daysGrown === 'number' && Number.isFinite(rawBed.daysGrown)
          ? Math.max(0, Math.min(growthDays, Math.floor(rawBed.daysGrown)))
          : 0;
      const plantedDay =
        typeof rawBed.plantedDay === 'number' && Number.isFinite(rawBed.plantedDay)
          ? Math.max(1, Math.floor(rawBed.plantedDay))
          : safeDay;
      beds.push({
        bedIndex: i,
        cropId: rawBed.cropId,
        daysGrown,
        growthDays,
        plantedDay,
      });
    } else {
      beds.push(createEmptyGardenBed(i));
    }
  }

  const seedInventory = createZeroCropMap();
  if (parsed.seedInventory && typeof parsed.seedInventory === 'object') {
    const rawSeeds = parsed.seedInventory as Partial<Record<GardenCropId, unknown>>;
    for (const id of GARDEN_CROP_IDS) {
      const val = rawSeeds[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        seedInventory[id] = Math.max(0, Math.floor(val));
      }
    }
  }

  const credits = createZeroCropMap();
  if (parsed.credits && typeof parsed.credits === 'object') {
    const rawCredits = parsed.credits as Partial<Record<GardenCropId, unknown>>;
    for (const id of GARDEN_CROP_IDS) {
      const val = rawCredits[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        credits[id] = Math.max(0, Math.floor(val));
      }
    }
  }

  return {
    unlocked,
    introSeen,
    unlockedBedCount,
    beds,
    seedInventory,
    credits,
    totalHarvests:
      typeof parsed.totalHarvests === 'number' &&
      Number.isFinite(parsed.totalHarvests)
        ? Math.max(0, Math.floor(parsed.totalHarvests))
        : 0,
    totalCreditsEarned:
      typeof parsed.totalCreditsEarned === 'number' &&
      Number.isFinite(parsed.totalCreditsEarned)
        ? Math.max(0, Math.floor(parsed.totalCreditsEarned))
        : 0,
    totalCreditsUsed:
      typeof parsed.totalCreditsUsed === 'number' &&
      Number.isFinite(parsed.totalCreditsUsed)
        ? Math.max(0, Math.floor(parsed.totalCreditsUsed))
        : 0,
    totalTakaSaved:
      typeof parsed.totalTakaSaved === 'number' &&
      Number.isFinite(parsed.totalTakaSaved)
        ? Math.max(0, roundCurrency(parsed.totalTakaSaved))
        : 0,
    lastFeedback: null,
  };
}
