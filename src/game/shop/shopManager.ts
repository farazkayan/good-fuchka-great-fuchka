import { formatTaka, roundCurrency } from '../day/economy';
import {
  DECORATION_CATALOG_BY_ID,
  createInitialEquippedDecorations,
  createInitialOwnedDecorations,
} from './decorationCatalog';
import {
  EQUIPMENT_CATALOG_BY_ID,
  createInitialEquipmentState,
  isEquipmentNeedingRepair,
} from './equipmentManager';
import {
  HELPER_CATALOG_BY_ID,
} from './helperCatalog';
import {
  INGREDIENT_CATALOG_BY_ID,
  createInitialUnlockedIngredients,
} from './ingredientCatalog';
import {
  KITCHEN_EQUIPMENT_BY_ID,
  createInitialKitchenEquipmentLevels,
  getNextKitchenEquipmentTier,
} from './kitchenEquipmentCatalog';
import type {
  DecorationId,
  EquipmentId,
  HelperId,
  KitchenEquipmentId,
  PlayableIngredientId,
  ShopActionOutcome,
  ShopIngredientId,
  ShopProgressState,
  ShopTransactionRecord,
  ShopUnlockRequirement,
  UpgradeId,
} from './shopTypes';
import {
  UPGRADE_CATALOG_BY_ID,
  createInitialUpgradeLevels,
  getNextUpgradeTier,
} from './upgradeCatalog';

export function isDoiFuchkaUnlocked(
  unlockedIngredients: readonly PlayableIngredientId[],
): boolean {
  return unlockedIngredients.includes('sweet_yogurt');
}

export function isUnlockRequirementMet(
  requirement: ShopUnlockRequirement | undefined,
  dayNumber: number,
  unlockedIngredients?: readonly PlayableIngredientId[],
): boolean {
  if (!requirement) {
    return true;
  }
  if (requirement.type === 'day') {
    return dayNumber >= (requirement.minDay ?? 1);
  }
  if (requirement.type === 'dish') {
    const dayMet = dayNumber >= (requirement.minDay ?? 1);
    if (!dayMet) {
      return false;
    }
    if (requirement.requiresDish === 'doi_fuchka') {
      return isDoiFuchkaUnlocked(unlockedIngredients ?? []);
    }
    return false;
  }
  if (requirement.type === 'ingredient') {
    const dayMet = dayNumber >= (requirement.minDay ?? 1);
    if (!dayMet) {
      return false;
    }
    if (requirement.requiresIngredient) {
      return (unlockedIngredients ?? []).includes(requirement.requiresIngredient);
    }
    return false;
  }
  // Future recipe/story/festival gates remain locked until explicitly enabled
  return false;
}

export function isHelperOwned(
  shopProgress: ShopProgressState,
  helperId: HelperId,
): boolean {
  return (shopProgress.ownedHelpers ?? []).includes(helperId);
}

export function isHelperEnabled(
  shopProgress: ShopProgressState,
  helperId: HelperId,
): boolean {
  return (
    isHelperOwned(shopProgress, helperId) &&
    (shopProgress.enabledHelpers ?? []).includes(helperId)
  );
}

export function createInitialShopProgress(): ShopProgressState {
  return {
    upgradeLevels: createInitialUpgradeLevels(),
    ownedHelpers: [],
    enabledHelpers: [],
    kitchenEquipmentLevels: createInitialKitchenEquipmentLevels(),
    unlockedIngredients: createInitialUnlockedIngredients(),
    ownedDecorations: createInitialOwnedDecorations(),
    equippedDecorations: createInitialEquippedDecorations(),
    equipment: createInitialEquipmentState(),
    transactions: [],
  };
}

function appendTransaction(
  existing: readonly ShopTransactionRecord[],
  record: ShopTransactionRecord,
): readonly ShopTransactionRecord[] {
  const next = [...existing, record];
  return next.length > 40 ? next.slice(next.length - 40) : next;
}

export function purchaseUpgrade(
  money: number,
  shopProgress: ShopProgressState,
  upgradeId: UpgradeId,
  dayNumber: number,
): ShopActionOutcome {
  const def = UPGRADE_CATALOG_BY_ID[upgradeId];
  if (!def) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Upgrade not found.',
      money,
      shopProgress,
    };
  }

  if (!isUnlockRequirementMet(def.unlockRequirement, dayNumber)) {
    return {
      ok: false,
      reason: 'locked',
      message: def.unlockRequirement?.label ?? `${def.name} is currently locked.`,
      money,
      shopProgress,
    };
  }

  const currentLevel = shopProgress.upgradeLevels[upgradeId] ?? 0;
  const nextTier = getNextUpgradeTier(upgradeId, currentLevel);
  if (!nextTier) {
    return {
      ok: false,
      reason: 'max_level',
      message: `${def.name} is already at maximum level.`,
      money,
      shopProgress,
    };
  }

  if (roundCurrency(money) < nextTier.cost) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need ${formatTaka(nextTier.cost)} to upgrade ${def.name}.`,
      money,
      shopProgress,
    };
  }

  const nextMoney = roundCurrency(money - nextTier.cost);
  const nextProgress: ShopProgressState = {
    ...shopProgress,
    upgradeLevels: {
      ...shopProgress.upgradeLevels,
      [upgradeId]: nextTier.level,
    },
    transactions: appendTransaction(shopProgress.transactions, {
      id: `upg_${upgradeId}_lv${nextTier.level}_d${dayNumber}`,
      dayNumber,
      category: 'upgrade',
      itemId: upgradeId,
      label: `${def.name} Lv.${nextTier.level}`,
      amount: nextTier.cost,
    }),
  };

  return {
    ok: true,
    message: `Upgraded ${def.name} to Lv.${nextTier.level}!`,
    money: nextMoney,
    shopProgress: nextProgress,
  };
}

export function purchaseKitchenEquipment(
  money: number,
  shopProgress: ShopProgressState,
  equipmentId: KitchenEquipmentId,
  dayNumber: number,
): ShopActionOutcome {
  const def = KITCHEN_EQUIPMENT_BY_ID[equipmentId];
  if (!def) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Kitchen equipment not found.',
      money,
      shopProgress,
    };
  }

  if (
    !isUnlockRequirementMet(
      def.unlockRequirement,
      dayNumber,
      shopProgress.unlockedIngredients,
    )
  ) {
    return {
      ok: false,
      reason: 'locked',
      message: def.unlockRequirement?.label ?? `${def.name} is currently locked.`,
      money,
      shopProgress,
    };
  }

  const currentLevels =
    shopProgress.kitchenEquipmentLevels ?? createInitialKitchenEquipmentLevels();
  const currentLevel = currentLevels[equipmentId] ?? 0;
  const nextTier = getNextKitchenEquipmentTier(equipmentId, currentLevel);
  if (!nextTier) {
    return {
      ok: false,
      reason: 'max_level',
      message: `${def.name} is already at maximum level.`,
      money,
      shopProgress,
    };
  }

  if (roundCurrency(money) < nextTier.cost) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need ${formatTaka(nextTier.cost)} to upgrade ${def.name}.`,
      money,
      shopProgress,
    };
  }

  const nextMoney = roundCurrency(money - nextTier.cost);
  const nextProgress: ShopProgressState = {
    ...shopProgress,
    kitchenEquipmentLevels: {
      ...currentLevels,
      [equipmentId]: nextTier.level,
    },
    transactions: appendTransaction(shopProgress.transactions, {
      id: `keq_${equipmentId}_lv${nextTier.level}_d${dayNumber}`,
      dayNumber,
      category: 'kitchen_equipment',
      itemId: equipmentId,
      label: `${def.name} Lv.${nextTier.level}`,
      amount: nextTier.cost,
    }),
  };

  return {
    ok: true,
    message:
      nextTier.level === 1
        ? `Installed ${nextTier.name} (Lv.1) in your kitchen!`
        : `Upgraded ${def.name} to Lv.${nextTier.level} — ${nextTier.name}!`,
    money: nextMoney,
    shopProgress: nextProgress,
  };
}

export function purchaseHelper(
  money: number,
  shopProgress: ShopProgressState,
  helperId: HelperId,
  dayNumber: number,
): ShopActionOutcome {
  const def = HELPER_CATALOG_BY_ID[helperId];
  if (!def) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Preparation helper not found.',
      money,
      shopProgress,
    };
  }

  if (
    !isUnlockRequirementMet(
      def.unlockRequirement,
      dayNumber,
      shopProgress.unlockedIngredients,
    )
  ) {
    return {
      ok: false,
      reason: 'locked',
      message: def.unlockRequirement?.label ?? `${def.name} is currently locked.`,
      money,
      shopProgress,
    };
  }

  const owned = shopProgress.ownedHelpers ?? [];
  if (owned.includes(helperId)) {
    return {
      ok: false,
      reason: 'already_owned',
      message: `${def.name} is already owned. Toggle it ON or OFF anytime.`,
      money,
      shopProgress,
    };
  }

  if (roundCurrency(money) < def.cost) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need ${formatTaka(def.cost)} to hire ${def.name}.`,
      money,
      shopProgress,
    };
  }

  const nextMoney = roundCurrency(money - def.cost);
  const enabled = shopProgress.enabledHelpers ?? [];
  const nextProgress: ShopProgressState = {
    ...shopProgress,
    ownedHelpers: [...owned, helperId],
    enabledHelpers: enabled.includes(helperId) ? enabled : [...enabled, helperId],
    transactions: appendTransaction(shopProgress.transactions, {
      id: `hlp_${helperId}_d${dayNumber}`,
      dayNumber,
      category: 'helper',
      itemId: helperId,
      label: `Unlocked ${def.name}`,
      amount: def.cost,
    }),
  };

  return {
    ok: true,
    message: `${def.name} unlocked & switched ON!`,
    money: nextMoney,
    shopProgress: nextProgress,
  };
}

export function toggleHelper(
  money: number,
  shopProgress: ShopProgressState,
  helperId: HelperId,
): ShopActionOutcome {
  const def = HELPER_CATALOG_BY_ID[helperId];
  if (!def) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Preparation helper not found.',
      money,
      shopProgress,
    };
  }

  const owned = shopProgress.ownedHelpers ?? [];
  if (!owned.includes(helperId)) {
    return {
      ok: false,
      reason: 'not_owned',
      message: `Purchase ${def.name} before switching it ON.`,
      money,
      shopProgress,
    };
  }

  const enabled = shopProgress.enabledHelpers ?? [];
  const isCurrentlyOn = enabled.includes(helperId);
  const nextEnabled = isCurrentlyOn
    ? enabled.filter((id) => id !== helperId)
    : [...enabled, helperId];

  return {
    ok: true,
    message: isCurrentlyOn
      ? `${def.name} switched OFF (manual mode).`
      : `${def.name} switched ON!`,
    money,
    shopProgress: {
      ...shopProgress,
      enabledHelpers: nextEnabled,
    },
  };
}

export function purchaseIngredient(
  money: number,
  shopProgress: ShopProgressState,
  ingredientId: ShopIngredientId,
  dayNumber: number,
): ShopActionOutcome {
  const def = INGREDIENT_CATALOG_BY_ID[ingredientId];
  if (!def) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Ingredient not found.',
      money,
      shopProgress,
    };
  }

  if (!def.playable) {
    return {
      ok: false,
      reason: 'not_purchasable',
      message: def.storyLockNote ?? `${def.name} unlocks later in the story.`,
      money,
      shopProgress,
    };
  }

  if (
    !isUnlockRequirementMet(
      def.unlockRequirement,
      dayNumber,
      shopProgress.unlockedIngredients,
    )
  ) {
    return {
      ok: false,
      reason: 'locked',
      message: def.unlockRequirement?.label ?? `${def.name} is currently locked.`,
      money,
      shopProgress,
    };
  }

  const playableId = ingredientId as PlayableIngredientId;
  if (shopProgress.unlockedIngredients.includes(playableId)) {
    return {
      ok: false,
      reason: 'already_owned',
      message: `${def.name} is already unlocked.`,
      money,
      shopProgress,
    };
  }

  if (roundCurrency(money) < def.unlockCost) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need ${formatTaka(def.unlockCost)} to unlock ${def.name}.`,
      money,
      shopProgress,
    };
  }

  const nextMoney = roundCurrency(money - def.unlockCost);
  const nextUnlocked = new Set<PlayableIngredientId>(shopProgress.unlockedIngredients);
  nextUnlocked.add(playableId);
  if (def.bundledIngredients) {
    for (const bundled of def.bundledIngredients) {
      nextUnlocked.add(bundled);
    }
  }
  const nextProgress: ShopProgressState = {
    ...shopProgress,
    unlockedIngredients: Array.from(nextUnlocked),
    transactions: appendTransaction(shopProgress.transactions, {
      id: `ing_${playableId}_d${dayNumber}`,
      dayNumber,
      category: 'ingredient',
      itemId: playableId,
      label:
        def.unlocksDish === 'doi_fuchka'
          ? 'Unlocked Doi Fuchka Menu'
          : `Unlocked ${def.name}`,
      amount: def.unlockCost,
    }),
  };

  return {
    ok: true,
    message:
      def.unlocksDish === 'doi_fuchka'
        ? 'Doi Fuchka Menu unlocked! Sweet Doi & Tamarind Chutney are ready for service!'
        : `${def.name} unlocked for tomorrow's kitchen!`,
    money: nextMoney,
    shopProgress: nextProgress,
  };
}

export function purchaseDecoration(
  money: number,
  shopProgress: ShopProgressState,
  decorationId: DecorationId,
  dayNumber: number,
): ShopActionOutcome {
  const def = DECORATION_CATALOG_BY_ID[decorationId];
  if (!def) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Decoration not found.',
      money,
      shopProgress,
    };
  }

  if (!isUnlockRequirementMet(def.unlockRequirement, dayNumber)) {
    return {
      ok: false,
      reason: 'locked',
      message: def.unlockRequirement?.label ?? `${def.name} is currently locked.`,
      money,
      shopProgress,
    };
  }

  if (shopProgress.ownedDecorations.includes(decorationId)) {
    return {
      ok: false,
      reason: 'already_owned',
      message: `${def.name} is already owned.`,
      money,
      shopProgress,
    };
  }

  if (roundCurrency(money) < def.cost) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need ${formatTaka(def.cost)} to buy ${def.name}.`,
      money,
      shopProgress,
    };
  }

  const nextMoney = roundCurrency(money - def.cost);
  const nextProgress: ShopProgressState = {
    ...shopProgress,
    ownedDecorations: [...shopProgress.ownedDecorations, decorationId],
    // Equip immediately on purchase so players get instant satisfaction and can toggle anytime
    equippedDecorations: {
      ...shopProgress.equippedDecorations,
      [def.category]: decorationId,
    },
    transactions: appendTransaction(shopProgress.transactions, {
      id: `dec_${decorationId}_d${dayNumber}`,
      dayNumber,
      category: 'decoration',
      itemId: decorationId,
      label: `Bought ${def.name}`,
      amount: def.cost,
    }),
  };

  return {
    ok: true,
    message: `Bought & equipped ${def.name}!`,
    money: nextMoney,
    shopProgress: nextProgress,
  };
}

export function equipDecoration(
  money: number,
  shopProgress: ShopProgressState,
  decorationId: DecorationId,
): ShopActionOutcome {
  const def = DECORATION_CATALOG_BY_ID[decorationId];
  if (!def) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Decoration not found.',
      money,
      shopProgress,
    };
  }

  if (!shopProgress.ownedDecorations.includes(decorationId)) {
    return {
      ok: false,
      reason: 'not_owned',
      message: `Purchase ${def.name} before equipping it.`,
      money,
      shopProgress,
    };
  }

  if (shopProgress.equippedDecorations[def.category] === decorationId) {
    return {
      ok: true,
      message: `${def.name} is already equipped.`,
      money,
      shopProgress,
    };
  }

  const nextProgress: ShopProgressState = {
    ...shopProgress,
    equippedDecorations: {
      ...shopProgress.equippedDecorations,
      [def.category]: decorationId,
    },
  };

  return {
    ok: true,
    message: `Equipped ${def.name}!`,
    money,
    shopProgress: nextProgress,
  };
}

export function repairEquipment(
  money: number,
  shopProgress: ShopProgressState,
  equipmentId: EquipmentId,
  dayNumber: number,
): ShopActionOutcome {
  const def = EQUIPMENT_CATALOG_BY_ID[equipmentId];
  const entry = shopProgress.equipment[equipmentId];
  if (!def || !entry) {
    return {
      ok: false,
      reason: 'unknown_item',
      message: 'Equipment unit not found.',
      money,
      shopProgress,
    };
  }

  if (!isEquipmentNeedingRepair(entry)) {
    return {
      ok: false,
      reason: 'not_needed',
      message: `${def.name} is already in good condition.`,
      money,
      shopProgress,
    };
  }

  if (roundCurrency(money) < def.repairCost) {
    return {
      ok: false,
      reason: 'insufficient_funds',
      message: `Need ${formatTaka(def.repairCost)} to repair ${def.name}.`,
      money,
      shopProgress,
    };
  }

  const nextMoney = roundCurrency(money - def.repairCost);
  const nextProgress: ShopProgressState = {
    ...shopProgress,
    equipment: {
      ...shopProgress.equipment,
      [equipmentId]: {
        ...entry,
        condition: 100,
        totalRepairs: entry.totalRepairs + 1,
      },
    },
    transactions: appendTransaction(shopProgress.transactions, {
      id: `rep_${equipmentId}_d${dayNumber}_${entry.totalRepairs + 1}`,
      dayNumber,
      category: 'repair',
      itemId: equipmentId,
      label: `Repaired ${def.name}`,
      amount: def.repairCost,
    }),
  };

  return {
    ok: true,
    message: `${def.name} restored to 100%!`,
    money: nextMoney,
    shopProgress: nextProgress,
  };
}
