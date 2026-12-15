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

export type TokAdditionType = 'lime' | 'fresh_mint' | 'khejur_gur';

export interface TokAdditionsState {
  readonly hasLime?: boolean;
  readonly hasMint?: boolean;
  readonly hasKhejurGur?: boolean;
}

export type ChiliLevel = 0 | 1 | 2;

export type TokPourLevel = 0 | 1 | 2;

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
  readonly slots: readonly ShellSlotState[];
  readonly tokLevel: TokPourLevel;
  readonly tokAdditions?: TokAdditionsState;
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

export function createEmptyPlateState(): PlateState {
  return {
    hasPlate: false,
    slots: Array.from({ length: MAX_PLATE_SLOTS }, (_, index) =>
      createEmptySlot(index),
    ),
    tokLevel: 0,
    tokAdditions: {},
  };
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

export function placeServingPlate(state: PlateState): PrepActionResult {
  if (state.hasPlate) {
    return { state, changed: false };
  }
  return {
    state: {
      ...state,
      hasPlate: true,
    },
    changed: true,
    feedback: 'Plate ready! Place crispy fuchka shells on the leaf.',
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

export function clearPlate(state: PlateState): PrepActionResult {
  if (!state.hasPlate) {
    return { state, changed: false };
  }
  return {
    state: createEmptyPlateState(),
    changed: true,
    feedback: 'Plate cleared. Grab a fresh plate to start over.',
  };
}
