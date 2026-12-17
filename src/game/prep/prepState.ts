import type { DishType } from './recipes';

export const MAX_PLATE_SLOTS = 6;

export type ShellStage = 'empty' | 'whole' | 'cracked' | 'filled';

export type GarnishType =
  | 'onion'
  | 'cilantro'
  | 'chili'
  | 'bhaja_masala'
  | 'black_salt'
  | 'boiled_egg'
  | 'mustard_oil'
  | 'naga_chili';

export type PlatterToppingType =
  | 'sev_bhujia'
  | 'crisp_cucumber'
  | 'onion'
  | 'cilantro'
  | 'chili'
  | 'bhaja_masala'
  | 'black_salt';

export type TokAdditionType = 'lime' | 'fresh_mint' | 'khejur_gur';

export interface TokAdditionsState {
  readonly hasLime?: boolean;
  readonly hasMint?: boolean;
  readonly hasKhejurGur?: boolean;
}

export type ChiliLevel = 0 | 1 | 2;

export type TokPourLevel = 0 | 1 | 2;

export type DoiLevel = 0 | 1 | 2;

export type ChutneyLevel = 0 | 1 | 2;

export interface PlatterToppingsState {
  readonly hasSev?: boolean;
  readonly hasCucumber?: boolean;
  readonly hasOnion?: boolean;
  readonly hasCilantro?: boolean;
  readonly chiliLevel?: ChiliLevel;
  readonly hasBhajaMasala?: boolean;
  readonly hasBlackSalt?: boolean;
}

export interface ShellSlotState {
  readonly index: number;
  readonly stage: ShellStage;
  readonly hasOnion: boolean;
  readonly hasCilantro: boolean;
  readonly chiliLevel: ChiliLevel;
  readonly hasBhajaMasala?: boolean;
  readonly hasBlackSalt?: boolean;
  readonly hasEgg?: boolean;
  readonly hasMustardOil?: boolean;
  readonly hasNagaChili?: boolean;
}

export interface PlateState {
  readonly hasPlate: boolean;
  /** Dish identity of this serving vessel; defaults to 'classic_fuchka' for legacy saves. */
  readonly dishType?: DishType;
  readonly slots: readonly ShellSlotState[];
  readonly tokLevel: TokPourLevel;
  readonly tokAdditions?: TokAdditionsState;
  /** Chilled sweet yogurt coating level for Doi Fuchka platters (0 = none, 1 = regular, 2 = extra). */
  readonly doiLevel?: DoiLevel;
  /** Thick tamarind chutney drizzle level for Doi Fuchka platters (0 = none, 1 = regular, 2 = extra). */
  readonly chutneyLevel?: ChutneyLevel;
  /** Platter-wide finishing garnishes applied over Sweet Doi on Doi Fuchka platters. */
  readonly platterToppings?: PlatterToppingsState;
}

export interface PrepActionResult {
  readonly state: PlateState;
  readonly changed: boolean;
  readonly feedback?: string;
}

export function createEmptySlot(index: number): ShellSlotState {
  return {
    index,
    stage: 'empty',
    hasOnion: false,
    hasCilantro: false,
    chiliLevel: 0,
    hasBhajaMasala: false,
    hasBlackSalt: false,
    hasEgg: false,
    hasMustardOil: false,
    hasNagaChili: false,
  };
}

export function createEmptyPlateState(dishType: DishType = 'classic_fuchka'): PlateState {
  return {
    hasPlate: false,
    dishType,
    slots: Array.from({ length: MAX_PLATE_SLOTS }, (_, index) =>
      createEmptySlot(index),
    ),
    tokLevel: 0,
    tokAdditions: {},
    doiLevel: 0,
    chutneyLevel: 0,
    platterToppings: {},
  };
}

export function getPlateDishType(state: PlateState): DishType {
  return state.dishType === 'doi_fuchka' ? 'doi_fuchka' : 'classic_fuchka';
}

export function getPlacedShellCount(state: PlateState): number {
  return state.slots.filter((slot) => slot.stage !== 'empty').length;
}

export function getFilledShellCount(state: PlateState): number {
  return state.slots.filter((slot) => slot.stage === 'filled').length;
}

export function canServePlate(state: PlateState): boolean {
  return state.hasPlate && getPlacedShellCount(state) > 0;
}

export function placeServingPlate(
  state: PlateState,
  dishType: DishType = 'classic_fuchka',
): PrepActionResult {
  if (state.hasPlate) {
    return { state, changed: false };
  }
  return {
    state: {
      ...state,
      hasPlate: true,
      dishType,
      doiLevel: 0,
      chutneyLevel: 0,
      platterToppings: {},
    },
    changed: true,
    feedback:
      dishType === 'doi_fuchka'
        ? 'Doi platter ready! Place crispy fuchka shells in two rows.'
        : 'Plate ready! Place crispy fuchka shells on the leaf.',
  };
}

export function placeShellInSlot(
  state: PlateState,
  slotIndex: number,
): PrepActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  const target = state.slots[slotIndex];
  if (!target || target.stage !== 'empty') {
    return { state, changed: false };
  }

  const nextSlots = state.slots.map((slot, idx) =>
    idx === slotIndex ? { ...slot, stage: 'whole' as const } : slot,
  );

  return {
    state: { ...state, slots: nextSlots },
    changed: true,
  };
}

export function placeShellInNextEmptySlot(state: PlateState): PrepActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  const emptyIndex = state.slots.findIndex((slot) => slot.stage === 'empty');
  if (emptyIndex === -1) {
    return {
      state,
      changed: false,
      feedback: 'All 6 slots on the plate are full!',
    };
  }
  return placeShellInSlot(state, emptyIndex);
}

export function removeShellFromSlot(
  state: PlateState,
  slotIndex: number,
): PrepActionResult {
  const target = state.slots[slotIndex];
  if (!state.hasPlate || !target || target.stage === 'empty') {
    return { state, changed: false };
  }

  const nextSlots = state.slots.map((slot, idx) =>
    idx === slotIndex ? createEmptySlot(idx) : slot,
  );

  return {
    state: { ...state, slots: nextSlots },
    changed: true,
    feedback: 'Removed shell from plate.',
  };
}

export function crackShellInSlot(
  state: PlateState,
  slotIndex: number,
): PrepActionResult {
  const target = state.slots[slotIndex];
  if (!state.hasPlate || !target) {
    return { state, changed: false };
  }
  if (target.stage !== 'whole') {
    return { state, changed: false };
  }

  const nextSlots = state.slots.map((slot, idx) =>
    idx === slotIndex ? { ...slot, stage: 'cracked' as const } : slot,
  );

  return {
    state: { ...state, slots: nextSlots },
    changed: true,
  };
}

export function fillShellInSlot(
  state: PlateState,
  slotIndex: number,
): PrepActionResult {
  const target = state.slots[slotIndex];
  if (!state.hasPlate || !target) {
    return { state, changed: false };
  }
  if (target.stage === 'whole') {
    return {
      state,
      changed: false,
      feedback: 'Tap the shell first to crack it open!',
    };
  }
  if (target.stage !== 'cracked') {
    return { state, changed: false };
  }

  const nextSlots = state.slots.map((slot, idx) =>
    idx === slotIndex ? { ...slot, stage: 'filled' as const } : slot,
  );

  return {
    state: { ...state, slots: nextSlots },
    changed: true,
  };
}

export function applyGarnishToSlot(
  state: PlateState,
  slotIndex: number,
  garnish: GarnishType,
): PrepActionResult {
  const target = state.slots[slotIndex];
  if (!state.hasPlate || !target || target.stage === 'empty') {
    return { state, changed: false };
  }
  if (target.stage === 'whole') {
    return {
      state,
      changed: false,
      feedback: 'Crack and fill the shell before adding garnishes!',
    };
  }
  if (target.stage === 'cracked') {
    return {
      state,
      changed: false,
      feedback: 'Scoop Aloo & Chola filling in before garnishing!',
    };
  }

  if (garnish === 'onion') {
    if (target.hasOnion) {
      return { state, changed: false };
    }
    const nextSlots = state.slots.map((slot, idx) =>
      idx === slotIndex ? { ...slot, hasOnion: true } : slot,
    );
    return { state: { ...state, slots: nextSlots }, changed: true };
  }

  if (garnish === 'cilantro') {
    if (target.hasCilantro) {
      return { state, changed: false };
    }
    const nextSlots = state.slots.map((slot, idx) =>
      idx === slotIndex ? { ...slot, hasCilantro: true } : slot,
    );
    return { state: { ...state, slots: nextSlots }, changed: true };
  }

  if (garnish === 'bhaja_masala') {
    if (target.hasBhajaMasala) {
      return { state, changed: false };
    }
    const nextSlots = state.slots.map((slot, idx) =>
      idx === slotIndex ? { ...slot, hasBhajaMasala: true } : slot,
    );
    return { state: { ...state, slots: nextSlots }, changed: true };
  }

  if (garnish === 'black_salt') {
    if (target.hasBlackSalt) {
      return { state, changed: false };
    }
    const nextSlots = state.slots.map((slot, idx) =>
      idx === slotIndex ? { ...slot, hasBlackSalt: true } : slot,
    );
    return { state: { ...state, slots: nextSlots }, changed: true };
  }

  if (garnish === 'boiled_egg') {
    if (target.hasEgg) {
      return { state, changed: false };
    }
    const nextSlots = state.slots.map((slot, idx) =>
      idx === slotIndex ? { ...slot, hasEgg: true } : slot,
    );
    return { state: { ...state, slots: nextSlots }, changed: true };
  }

  if (garnish === 'mustard_oil') {
    if (target.hasMustardOil) {
      return { state, changed: false };
    }
    const nextSlots = state.slots.map((slot, idx) =>
      idx === slotIndex ? { ...slot, hasMustardOil: true } : slot,
    );
    return { state: { ...state, slots: nextSlots }, changed: true };
  }

  if (garnish === 'naga_chili') {
    if (target.hasNagaChili) {
      return { state, changed: false };
    }
    const nextSlots = state.slots.map((slot, idx) =>
      idx === slotIndex ? { ...slot, hasNagaChili: true } : slot,
    );
    return { state: { ...state, slots: nextSlots }, changed: true };
  }

  // Green chili supports 0 -> 1 (medium) -> 2 (extra spicy)
  if (target.chiliLevel >= 2) {
    return { state, changed: false, feedback: 'Already extra spicy!' };
  }
  const nextLevel = (target.chiliLevel + 1) as ChiliLevel;
  const nextSlots = state.slots.map((slot, idx) =>
    idx === slotIndex ? { ...slot, chiliLevel: nextLevel } : slot,
  );
  return { state: { ...state, slots: nextSlots }, changed: true };
}

export function pourTamarindTok(state: PlateState): PrepActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  if (getPlateDishType(state) === 'doi_fuchka') {
    return {
      state,
      changed: false,
      feedback: 'Doi Fuchka uses Sweet Doi & Tamarind Chutney—no tok bowl!',
    };
  }
  if (state.tokLevel >= 2) {
    return {
      state,
      changed: false,
      feedback: 'Katori is brimming with extra tangy tamarind tok!',
    };
  }
  const nextTok = (state.tokLevel + 1) as TokPourLevel;
  return {
    state: { ...state, tokLevel: nextTok },
    changed: true,
    feedback:
      nextTok === 1
        ? 'Regular tamarind tok poured!'
        : 'Extra tangy tamarind tok poured!',
  };
}

export function applyTokAddition(
  state: PlateState,
  addition: TokAdditionType,
): PrepActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  if (getPlateDishType(state) === 'doi_fuchka') {
    return {
      state,
      changed: false,
      feedback: 'Tok infusions are for Classic Fuchka bowls only!',
    };
  }
  if (state.tokLevel < 1) {
    return {
      state,
      changed: false,
      feedback: 'Pour Tamarind Tok into the center katori first!',
    };
  }

  const current = state.tokAdditions ?? {};

  if (addition === 'lime') {
    if (current.hasLime) {
      return {
        state,
        changed: false,
        feedback: 'Fresh Bengali lime is already squeezed into the tok!',
      };
    }
    return {
      state: { ...state, tokAdditions: { ...current, hasLime: true } },
      changed: true,
      feedback: 'Squeezed fresh lebu lime into the tamarind tok!',
    };
  }

  if (addition === 'fresh_mint') {
    if (current.hasMint) {
      return {
        state,
        changed: false,
        feedback: 'Fresh pudina mint is already steeped in the tok!',
      };
    }
    return {
      state: { ...state, tokAdditions: { ...current, hasMint: true } },
      changed: true,
      feedback: 'Steeped fresh pudina mint leaves into the tok!',
    };
  }

  if (current.hasKhejurGur) {
    return {
      state,
      changed: false,
      feedback: 'Sweet khejur gur is already swirled into the tok!',
    };
  }
  return {
    state: { ...state, tokAdditions: { ...current, hasKhejurGur: true } },
    changed: true,
    feedback: 'Swirled rich winter khejur gur into the tamarind tok!',
  };
}

export function applySweetDoi(state: PlateState): PrepActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      feedback: 'Place the Doi Fuchka serving platter onto the mat first!',
    };
  }
  if (getPlateDishType(state) !== 'doi_fuchka') {
    return {
      state,
      changed: false,
      feedback: 'Chilled Sweet Doi is prepared on a Doi Fuchka platter!',
    };
  }
  const placed = getPlacedShellCount(state);
  const filled = getFilledShellCount(state);
  if (placed === 0 || filled < placed) {
    return {
      state,
      changed: false,
      feedback: 'Crack & fill all shells with Aloo & Chola before spooning Sweet Doi!',
    };
  }
  const current = state.doiLevel ?? 0;
  if (current >= 2) {
    return {
      state,
      changed: false,
      feedback: 'Platter is already coated with extra generous chilled Sweet Doi!',
    };
  }
  const nextDoi = (current + 1) as DoiLevel;
  return {
    state: { ...state, doiLevel: nextDoi },
    changed: true,
    feedback:
      nextDoi === 1
        ? 'Spooned chilled Sweet Doi evenly over the filled shells!'
        : 'Added extra generous chilled Sweet Doi swirl!',
  };
}

export function applyTamarindChutney(state: PlateState): PrepActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      feedback: 'Place the Doi Fuchka serving platter onto the mat first!',
    };
  }
  if (getPlateDishType(state) !== 'doi_fuchka') {
    return {
      state,
      changed: false,
      feedback: 'Thick Tamarind Chutney is drizzled onto Doi Fuchka platters!',
    };
  }
  if ((state.doiLevel ?? 0) < 1) {
    return {
      state,
      changed: false,
      feedback: 'Spoon chilled Sweet Doi over the filled shells before drizzling chutney!',
    };
  }
  const current = state.chutneyLevel ?? 0;
  if (current >= 2) {
    return {
      state,
      changed: false,
      feedback: 'Extra Tamarind Chutney ribbons are already drizzled!',
    };
  }
  const nextChutney = (current + 1) as ChutneyLevel;
  return {
    state: { ...state, chutneyLevel: nextChutney },
    changed: true,
    feedback:
      nextChutney === 1
        ? 'Drizzled glossy Tamarind Chutney ribbons across the platter!'
        : 'Added extra sweet-tangy Tamarind Chutney drizzle!',
  };
}

export function applyPlatterTopping(
  state: PlateState,
  topping: PlatterToppingType,
): PrepActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      feedback: 'Place the Doi Fuchka serving platter onto the mat first!',
    };
  }
  if (getPlateDishType(state) !== 'doi_fuchka') {
    return {
      state,
      changed: false,
      feedback: 'Platter finishing toppings are for Doi Fuchka platters!',
    };
  }
  if ((state.doiLevel ?? 0) < 1) {
    return {
      state,
      changed: false,
      feedback: 'Spoon chilled Sweet Doi over the shells before adding toppings!',
    };
  }

  const current = state.platterToppings ?? {};

  if (topping === 'sev_bhujia') {
    if (current.hasSev) {
      return { state, changed: false, feedback: 'Crunchy Sev is already scattered!' };
    }
    return {
      state: { ...state, platterToppings: { ...current, hasSev: true } },
      changed: true,
      feedback: 'Scattered crispy golden Crunchy Sev across the Doi Fuchka!',
    };
  }

  if (topping === 'crisp_cucumber') {
    if (current.hasCucumber) {
      return { state, changed: false, feedback: 'Fresh cucumber cubes are already on!' };
    }
    return {
      state: { ...state, platterToppings: { ...current, hasCucumber: true } },
      changed: true,
      feedback: 'Scattered crisp diced cucumber over the chilled Doi Fuchka!',
    };
  }

  if (topping === 'onion') {
    if (current.hasOnion) {
      return { state, changed: false, feedback: 'Diced red onion is already scattered!' };
    }
    return {
      state: { ...state, platterToppings: { ...current, hasOnion: true } },
      changed: true,
      feedback: 'Sprinkled crisp diced red onion over the Doi platter!',
    };
  }

  if (topping === 'cilantro') {
    if (current.hasCilantro) {
      return { state, changed: false, feedback: 'Fresh cilantro is already scattered!' };
    }
    return {
      state: { ...state, platterToppings: { ...current, hasCilantro: true } },
      changed: true,
      feedback: 'Topped the Doi Fuchka platter with fresh cilantro!',
    };
  }

  if (topping === 'bhaja_masala') {
    if (current.hasBhajaMasala) {
      return { state, changed: false, feedback: 'Bhaja Masala is already dusted!' };
    }
    return {
      state: { ...state, platterToppings: { ...current, hasBhajaMasala: true } },
      changed: true,
      feedback: 'Dusted fragrant roasted Bhaja Masala across the platter!',
    };
  }

  if (topping === 'black_salt') {
    if (current.hasBlackSalt) {
      return { state, changed: false, feedback: 'Bit Lobon is already pinched on!' };
    }
    return {
      state: { ...state, platterToppings: { ...current, hasBlackSalt: true } },
      changed: true,
      feedback: 'Pinched aromatic Bit Lobon over the chilled Doi platter!',
    };
  }

  // Green chili supports 0 -> 1 (medium) -> 2 (spicy) across the platter
  const currentChili = current.chiliLevel ?? 0;
  if (currentChili >= 2) {
    return { state, changed: false, feedback: 'Platter already has extra spicy green chili!' };
  }
  const nextChili = (currentChili + 1) as ChiliLevel;
  return {
    state: { ...state, platterToppings: { ...current, chiliLevel: nextChili } },
    changed: true,
    feedback:
      nextChili === 1
        ? 'Scattered green chili slices (1× Medium)!'
        : 'Added fiery green chili kick (2× Spicy)!',
  };
}

export function clearPlate(state: PlateState): PrepActionResult {
  if (!state.hasPlate) {
    return { state, changed: false };
  }
  const dish = getPlateDishType(state);
  return {
    state: createEmptyPlateState(dish),
    changed: true,
    feedback:
      dish === 'doi_fuchka'
        ? 'Platter cleared. Grab a fresh Doi platter to start over.'
        : 'Plate cleared. Grab a fresh plate to start over.',
  };
}

// ---------------------------------------------------------------------------
// Task 015 — Controlled Equipment Batch & Metered Dispensing Helpers
// ---------------------------------------------------------------------------

export interface PrepBatchActionResult extends PrepActionResult {
  readonly affectedSlots: readonly number[];
  readonly appliedCount: number;
}

export interface TokDispenseResult extends PrepActionResult {
  readonly tokPortionsAdded: number;
  readonly infusionAdded?: TokAdditionType;
}

export interface DoiDispenseResult extends PrepActionResult {
  readonly portionsAdded: number;
}

function buildSlotTraversalOrder(preferredStartSlot?: number): number[] {
  const order: number[] = [];
  if (
    preferredStartSlot !== undefined &&
    Number.isInteger(preferredStartSlot) &&
    preferredStartSlot >= 0 &&
    preferredStartSlot < MAX_PLATE_SLOTS
  ) {
    order.push(preferredStartSlot);
  }
  for (let i = 0; i < MAX_PLATE_SLOTS; i += 1) {
    if (!order.includes(i)) {
      order.push(i);
    }
  }
  return order;
}

/**
 * Stages up to `maxCount` whole crispy shells into empty slots on the active plate.
 */
export function stageMultipleShells(
  state: PlateState,
  maxCount: number,
): PrepBatchActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  const limit = Math.max(0, Math.floor(maxCount));
  if (limit === 0) {
    return { state, changed: false, affectedSlots: [], appliedCount: 0 };
  }

  const affectedSlots: number[] = [];
  const nextSlots = state.slots.map((slot) => {
    if (slot.stage === 'empty' && affectedSlots.length < limit) {
      affectedSlots.push(slot.index);
      return { ...slot, stage: 'whole' as const };
    }
    return slot;
  });

  if (affectedSlots.length === 0) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: 'All 6 slots already have shells!',
    };
  }

  return {
    state: { ...state, slots: nextSlots },
    changed: true,
    affectedSlots,
    appliedCount: affectedSlots.length,
    feedback:
      affectedSlots.length === 1
        ? 'Staged 1 crispy fuchka shell onto the plate!'
        : `Staged ${affectedSlots.length} crispy fuchka shells onto the plate!`,
  };
}

/**
 * Cracks up to `maxCount` whole shells currently on the plate.
 */
export function crackMultipleShells(
  state: PlateState,
  maxCount: number,
): PrepBatchActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  const limit = Math.max(0, Math.floor(maxCount));
  if (limit === 0) {
    return { state, changed: false, affectedSlots: [], appliedCount: 0 };
  }

  const affectedSlots: number[] = [];
  const nextSlots = state.slots.map((slot) => {
    if (slot.stage === 'whole' && affectedSlots.length < limit) {
      affectedSlots.push(slot.index);
      return { ...slot, stage: 'cracked' as const };
    }
    return slot;
  });

  if (affectedSlots.length === 0) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: 'No uncracked shells left to crack!',
    };
  }

  return {
    state: { ...state, slots: nextSlots },
    changed: true,
    affectedSlots,
    appliedCount: affectedSlots.length,
    feedback:
      affectedSlots.length === 1
        ? 'Cracked 1 crispy shell open!'
        : `Batch-cracked ${affectedSlots.length} crispy shells open!`,
  };
}

/**
 * Fills up to `maxCount` cracked shells with Aloo & Chola filling.
 * When `preferredStartSlot` is provided (manual tap assist), fills that slot first.
 */
export function fillMultipleShells(
  state: PlateState,
  maxCount: number,
  preferredStartSlot?: number,
): PrepBatchActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  const limit = Math.max(0, Math.floor(maxCount));
  if (limit === 0) {
    return { state, changed: false, affectedSlots: [], appliedCount: 0 };
  }

  const order = buildSlotTraversalOrder(preferredStartSlot);
  const chosenSet = new Set<number>();
  const affectedSlots: number[] = [];

  for (const idx of order) {
    if (affectedSlots.length >= limit) break;
    const slot = state.slots[idx];
    if (slot && slot.stage === 'cracked') {
      chosenSet.add(idx);
      affectedSlots.push(idx);
    }
  }

  if (affectedSlots.length === 0) {
    const hasWhole = state.slots.some((slot) => slot.stage === 'whole');
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: hasWhole
        ? 'Crack the shells open before pressing Aloo & Chola filling!'
        : 'No cracked shells waiting for Aloo & Chola filling.',
    };
  }

  const nextSlots = state.slots.map((slot) =>
    chosenSet.has(slot.index) ? { ...slot, stage: 'filled' as const } : slot,
  );

  return {
    state: { ...state, slots: nextSlots },
    changed: true,
    affectedSlots,
    appliedCount: affectedSlots.length,
    feedback:
      affectedSlots.length === 1
        ? 'Portioned Aloo & Chola into 1 shell!'
        : `Portioned Aloo & Chola into ${affectedSlots.length} shells!`,
  };
}

function slotNeedsGarnish(
  slot: ShellSlotState,
  garnish: GarnishType,
  chiliTargetTier: 0 | 1,
): boolean {
  if (slot.stage !== 'filled') return false;
  switch (garnish) {
    case 'onion':
      return !slot.hasOnion;
    case 'cilantro':
      return !slot.hasCilantro;
    case 'bhaja_masala':
      return !slot.hasBhajaMasala;
    case 'black_salt':
      return !slot.hasBlackSalt;
    case 'boiled_egg':
      return !slot.hasEgg;
    case 'mustard_oil':
      return !slot.hasMustardOil;
    case 'naga_chili':
      return !slot.hasNagaChili;
    case 'chili':
      return slot.chiliLevel === chiliTargetTier;
  }
}

/**
 * Applies a player-selected Classic Fuchka garnish to up to `maxCount` eligible
 * filled shells. For Green Chili, advances one heat tier at a time (0→1 first,
 * and only 1→2 once no 0-heat filled shells remain or when explicitly tapping a
 * 1× chili shell) to avoid accidental overspicing.
 */
export function applyGarnishBatch(
  state: PlateState,
  garnish: GarnishType,
  maxCount: number,
  preferredStartSlot?: number,
): PrepBatchActionResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  const limit = Math.max(0, Math.floor(maxCount));
  if (limit === 0) {
    return { state, changed: false, affectedSlots: [], appliedCount: 0 };
  }

  const filledCount = getFilledShellCount(state);
  if (filledCount === 0) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback: 'Crack and fill shells with Aloo & Chola before garnishing!',
    };
  }

  let chiliTargetTier: 0 | 1 = 0;
  if (garnish === 'chili') {
    const preferred =
      preferredStartSlot !== undefined ? state.slots[preferredStartSlot] : undefined;
    if (preferred && preferred.stage === 'filled' && preferred.chiliLevel === 1) {
      chiliTargetTier = 1;
    } else {
      const anyZeroHeat = state.slots.some(
        (slot) => slot.stage === 'filled' && slot.chiliLevel === 0,
      );
      chiliTargetTier = anyZeroHeat ? 0 : 1;
    }
  }

  const order = buildSlotTraversalOrder(preferredStartSlot);
  const affectedSlots: number[] = [];
  let nextState = state;

  for (const idx of order) {
    if (affectedSlots.length >= limit) break;
    const slot = nextState.slots[idx];
    if (slot && slotNeedsGarnish(slot, garnish, chiliTargetTier)) {
      const single = applyGarnishToSlot(nextState, idx, garnish);
      if (single.changed) {
        nextState = single.state;
        affectedSlots.push(idx);
      }
    }
  }

  if (affectedSlots.length === 0) {
    return {
      state,
      changed: false,
      affectedSlots: [],
      appliedCount: 0,
      feedback:
        garnish === 'chili'
          ? 'All filled shells are already at maximum spice!'
          : 'All filled shells already have this garnish!',
    };
  }

  return {
    state: nextState,
    changed: true,
    affectedSlots,
    appliedCount: affectedSlots.length,
  };
}

/**
 * Metered Tok Dispenser pour (Classic Fuchka only).
 * Dispenses exact portions needed to reach `targetLevel` (1 = Regular, 2 = Extra Tangy).
 */
export function dispenseTamarindTok(
  state: PlateState,
  targetLevel: 1 | 2,
): TokDispenseResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      tokPortionsAdded: 0,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  if (getPlateDishType(state) === 'doi_fuchka') {
    return {
      state,
      changed: false,
      tokPortionsAdded: 0,
      feedback: 'Tok Dispenser is for Classic Fuchka—use the Doi Chiller for Doi platters!',
    };
  }
  if (state.tokLevel >= targetLevel) {
    return {
      state,
      changed: false,
      tokPortionsAdded: 0,
      feedback:
        targetLevel === 1
          ? 'Regular 1× tamarind tok is already poured!'
          : 'Katori is already brimming with 2× Extra Tangy tok!',
    };
  }

  const portions = targetLevel - state.tokLevel;
  return {
    state: { ...state, tokLevel: targetLevel },
    changed: true,
    tokPortionsAdded: portions,
    feedback:
      targetLevel === 1
        ? 'Dispensed metered 1× tamarind tok!'
        : 'Dispensed 2× Extra Tangy tamarind tok!',
  };
}

/**
 * Lv 3 Precision Infusion Tower action (Classic Fuchka only).
 * Ensures at least 1× tamarind tok is poured and applies the player's selected infusion.
 */
export function dispenseTamarindTokWithInfusion(
  state: PlateState,
  infusion: TokAdditionType,
): TokDispenseResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      tokPortionsAdded: 0,
      feedback: 'Place a serving plate onto the mat first!',
    };
  }
  if (getPlateDishType(state) === 'doi_fuchka') {
    return {
      state,
      changed: false,
      tokPortionsAdded: 0,
      feedback: 'Tok infusions are for Classic Fuchka bowls only!',
    };
  }

  let workingState = state;
  let tokPortionsAdded = 0;

  if (workingState.tokLevel < 1) {
    workingState = { ...workingState, tokLevel: 1 };
    tokPortionsAdded = 1;
  }

  const infused = applyTokAddition(workingState, infusion);
  const infusionAdded = infused.changed ? infusion : undefined;
  if (infused.changed) {
    workingState = infused.state;
  }

  if (tokPortionsAdded === 0 && !infusionAdded) {
    return {
      state,
      changed: false,
      tokPortionsAdded: 0,
      feedback: infused.feedback ?? 'Tok already has that infusion!',
    };
  }

  const infusionLabel =
    infusion === 'lime'
      ? 'Lebu Lime'
      : infusion === 'fresh_mint'
        ? 'Fresh Mint'
        : 'Khejur Gur';

  return {
    state: workingState,
    changed: true,
    tokPortionsAdded,
    infusionAdded,
    feedback:
      tokPortionsAdded > 0
        ? `Dispensed 1× tamarind tok infused with ${infusionLabel}!`
        : `Infused tamarind tok with ${infusionLabel}!`,
  };
}

/**
 * Metered Doi Chiller & Dispenser pour (Doi Fuchka only).
 * Dispenses exact portions needed to reach `targetLevel` (1 = Regular, 2 = Extra Sweet Doi).
 */
export function dispenseSweetDoi(
  state: PlateState,
  targetLevel: 1 | 2,
): DoiDispenseResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback: 'Place the Doi Fuchka serving platter onto the mat first!',
    };
  }
  if (getPlateDishType(state) !== 'doi_fuchka') {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback: 'Chilled Sweet Doi is for Doi Fuchka platters only!',
    };
  }
  const placed = getPlacedShellCount(state);
  const filled = getFilledShellCount(state);
  if (placed === 0 || filled < placed) {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback: 'Crack & fill all shells with Aloo & Chola before dispensing Sweet Doi!',
    };
  }
  const current = state.doiLevel ?? 0;
  if (current >= targetLevel) {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback:
        targetLevel === 1
          ? 'Chilled 1× Sweet Doi coating is already applied!'
          : 'Platter already has extra generous 2× chilled Sweet Doi!',
    };
  }

  const portionsAdded = targetLevel - current;
  return {
    state: { ...state, doiLevel: targetLevel },
    changed: true,
    portionsAdded,
    feedback:
      targetLevel === 1
        ? 'Dispensed smooth chilled 1× Sweet Doi coating!'
        : 'Dispensed extra generous 2× chilled Sweet Doi swirl!',
  };
}

/**
 * Metered Tamarind Chutney ribbon spout on Lv 3 Doi Chiller (Doi Fuchka only).
 * Strictly distinct from Sweet Doi and Classic Tamarind Tok.
 */
export function dispenseTamarindChutney(
  state: PlateState,
  targetLevel: 1 | 2,
): DoiDispenseResult {
  if (!state.hasPlate) {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback: 'Place the Doi Fuchka serving platter onto the mat first!',
    };
  }
  if (getPlateDishType(state) !== 'doi_fuchka') {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback: 'Thick Tamarind Chutney is drizzled onto Doi Fuchka platters only!',
    };
  }
  if ((state.doiLevel ?? 0) < 1) {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback: 'Coat the filled shells with chilled Sweet Doi before drizzling chutney!',
    };
  }
  const current = state.chutneyLevel ?? 0;
  if (current >= targetLevel) {
    return {
      state,
      changed: false,
      portionsAdded: 0,
      feedback:
        targetLevel === 1
          ? 'Regular 1× Tamarind Chutney ribbons are already drizzled!'
          : 'Platter already has 2× Extra Tamarind Chutney drizzle!',
    };
  }

  const portionsAdded = targetLevel - current;
  return {
    state: { ...state, chutneyLevel: targetLevel },
    changed: true,
    portionsAdded,
    feedback:
      targetLevel === 1
        ? 'Drizzled metered 1× Tamarind Chutney ribbons!'
        : 'Drizzled generous 2× Extra Tamarind Chutney ribbons!',
  };
}

