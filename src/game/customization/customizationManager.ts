import { roundCurrency } from '../day/economy';
import type {
  CustomizationDraftState,
  CustomizationPurchaseResult,
  CustomizationSurfaceType,
  CustomizationTarget,
  ItemPresentationStatus,
  LayoutPresetSlot,
  PlacedAnchorInstance,
  PresetApplyResult,
  RestaurantCustomizationState,
  RestaurantLayoutData,
  RestaurantSurfacesState,
  WindowGroupLayoutState,
  WindowTreatmentApplyMode,
} from './customizationTypes';
import {
  canPlaceItemOnTarget,
  isAnchorActiveInLayout,
  isWindowBayAnchorId,
  LEGACY_V1_ANCHOR_ID_MAP,
  RESTAURANT_ANCHORS,
  RESTAURANT_ANCHORS_BY_ID,
  WINDOW_BAY_ANCHOR_IDS,
} from './restaurantAnchors';
import {
  DEFAULT_SURFACE_ITEMS,
  getCatalogItemById,
  getDefaultOwnedCustomizationIds,
  RESTAURANT_CATALOG_BY_ID,
} from './restaurantCatalog';

function toPaisa(amount: number): number {
  return Math.round(amount * 100);
}

export const CUSTOMIZATION_SCHEMA_VERSION = 2;

export const DEFAULT_PRESET_NAMES: readonly [string, string, string] = [
  'Maple Row Classic',
  'Evening Bistro',
  'Seasonal Look',
];

function buildInstancesFromAnchors(
  anchors: Readonly<Record<string, string | null>>,
): readonly PlacedAnchorInstance[] {
  const instances: PlacedAnchorInstance[] = [];
  for (const anchor of RESTAURANT_ANCHORS) {
    const itemId = anchors[anchor.id];
    if (itemId) {
      instances.push({
        instanceId: `inst_${anchor.id}`,
        anchorId: anchor.id,
        itemId,
        ...(anchor.groupId ? { groupId: anchor.groupId } : {}),
      });
    }
  }
  return instances;
}

function inferWindowGroupFromAnchors(
  anchors: Readonly<Record<string, string | null>>,
  explicitMode?: WindowTreatmentApplyMode,
): WindowGroupLayoutState {
  const bayItems = WINDOW_BAY_ANCHOR_IDS.map((id) => anchors[id] ?? null);
  const allEqual = bayItems.every((item) => item === bayItems[0]);
  if (explicitMode === 'per_window') {
    return {
      mode: 'per_window',
      linkedItemId: allEqual ? bayItems[0] ?? null : null,
    };
  }
  if (allEqual) {
    return {
      mode: 'linked_all',
      linkedItemId: bayItems[0] ?? null,
    };
  }
  return {
    mode: 'per_window',
    linkedItemId: null,
  };
}

export function createDefaultRestaurantLayout(): RestaurantLayoutData {
  const anchors: Record<string, string | null> = {};
  for (const anchor of RESTAURANT_ANCHORS) {
    anchors[anchor.id] = anchor.defaultItemId;
  }
  return {
    surfaces: {
      wall: DEFAULT_SURFACE_ITEMS.wall,
      floor: DEFAULT_SURFACE_ITEMS.floor,
      counter: DEFAULT_SURFACE_ITEMS.counter,
    },
    anchors,
    windowGroup: {
      mode: 'linked_all',
      linkedItemId: null,
    },
    instances: buildInstancesFromAnchors(anchors),
  };
}

export function cloneRestaurantLayout(
  layout: RestaurantLayoutData,
): RestaurantLayoutData {
  const anchors = { ...layout.anchors };
  return {
    surfaces: { ...layout.surfaces },
    anchors,
    windowGroup: { ...layout.windowGroup },
    instances: buildInstancesFromAnchors(anchors),
  };
}

export function createInitialCustomizationState(): RestaurantCustomizationState {
  const defaultLayout = createDefaultRestaurantLayout();
  return {
    schemaVersion: CUSTOMIZATION_SCHEMA_VERSION,
    ownedItemIds: [...getDefaultOwnedCustomizationIds()],
    savedLayout: defaultLayout,
    presets: [
      {
        slotIndex: 0,
        name: DEFAULT_PRESET_NAMES[0],
        layout: cloneRestaurantLayout(defaultLayout),
        updatedAtIso: null,
      },
      {
        slotIndex: 1,
        name: DEFAULT_PRESET_NAMES[1],
        layout: null,
        updatedAtIso: null,
      },
      {
        slotIndex: 2,
        name: DEFAULT_PRESET_NAMES[2],
        layout: null,
        updatedAtIso: null,
      },
    ],
    activePresetSlot: 0,
  };
}

function sanitizeLayoutAgainstOwned(
  rawLayout: unknown,
  ownedSet: ReadonlySet<string>,
  sourceSchemaVersion: number = CUSTOMIZATION_SCHEMA_VERSION,
): { readonly layout: RestaurantLayoutData; readonly fallbackCount: number } {
  const defaults = createDefaultRestaurantLayout();
  let fallbackCount = 0;

  if (!rawLayout || typeof rawLayout !== 'object') {
    return { layout: defaults, fallbackCount: 0 };
  }

  const candidate = rawLayout as Partial<RestaurantLayoutData>;
  const rawSurfaces =
    candidate.surfaces && typeof candidate.surfaces === 'object'
      ? (candidate.surfaces as Partial<RestaurantSurfacesState>)
      : {};

  const resolveSurface = (
    surface: CustomizationSurfaceType,
    rawId: unknown,
  ): string => {
    if (typeof rawId !== 'string') return defaults.surfaces[surface];
    const def = RESTAURANT_CATALOG_BY_ID[rawId];
    if (def && def.surfaceType === surface && ownedSet.has(rawId)) {
      return rawId;
    }
    fallbackCount += 1;
    return defaults.surfaces[surface];
  };

  const surfaces: RestaurantSurfacesState = {
    wall: resolveSurface('wall', rawSurfaces.wall),
    floor: resolveSurface('floor', rawSurfaces.floor),
    counter: resolveSurface('counter', rawSurfaces.counter),
  };

  const anchors: Record<string, string | null> = { ...defaults.anchors };
  const rawAnchors =
    candidate.anchors && typeof candidate.anchors === 'object'
      ? (candidate.anchors as Record<string, unknown>)
      : null;

  if (rawAnchors) {
    // Detect whether this is a legacy v1 single-table layout
    const isLegacyV1 =
      sourceSchemaVersion < 2 &&
      !('table_center_front' in rawAnchors) &&
      ('dining_center_set' in rawAnchors || 'dining_right_table' in rawAnchors);

    // Build normalized lookup translating v1 anchor IDs -> v2 anchor IDs without losing custom placements
    const translated: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(rawAnchors)) {
      const mappedKey = LEGACY_V1_ANCHOR_ID_MAP[key] ?? key;
      if (isLegacyV1) {
        // In v1 saves, right table & center chairs were empty `null` by default because the
        // old compound set hid them; upgrade empty legacy slots to our furnished v2 defaults
        // while preserving any explicitly placed custom items!
        if (
          val === null &&
          (mappedKey === 'table_right_bay' ||
            mappedKey === 'chair_center_front_l' ||
            mappedKey === 'chair_center_front_r' ||
            mappedKey === 'chair_right_bay_l' ||
            mappedKey === 'chair_right_bay_r')
        ) {
          continue;
        }
      }
      translated[mappedKey] = val;
    }

    for (const anchor of RESTAURANT_ANCHORS) {
      if (!(anchor.id in translated)) continue;
      const val = translated[anchor.id];
      if (val === null) {
        anchors[anchor.id] = null;
        continue;
      }
      if (typeof val === 'string') {
        const def = RESTAURANT_CATALOG_BY_ID[val];
        const compatible =
          def !== undefined &&
          ownedSet.has(val) &&
          def.compatibleCategories.some((c) =>
            anchor.allowedCategories.includes(c),
          );
        if (compatible) {
          anchors[anchor.id] = val;
        } else {
          fallbackCount += 1;
          anchors[anchor.id] = anchor.defaultItemId;
        }
      } else {
        fallbackCount += 1;
        anchors[anchor.id] = anchor.defaultItemId;
      }
    }
  }

  // Resolve windowGroup cleanly (supports linked_all default + per_window override)
  const rawWg = candidate.windowGroup as Partial<WindowGroupLayoutState> | undefined;
  let windowGroup: WindowGroupLayoutState;
  if (rawWg && rawWg.mode === 'linked_all') {
    const rawLinked = rawWg.linkedItemId ?? null;
    let validLinked: string | null = null;
    if (typeof rawLinked === 'string') {
      const def = RESTAURANT_CATALOG_BY_ID[rawLinked];
      if (def && ownedSet.has(rawLinked) && def.compatibleCategories.includes('windows')) {
        validLinked = rawLinked;
      } else {
        fallbackCount += 1;
      }
    }
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      anchors[bayId] = validLinked;
    }
    windowGroup = {
      mode: 'linked_all',
      linkedItemId: validLinked,
    };
  } else {
    windowGroup = inferWindowGroupFromAnchors(
      anchors,
      rawWg?.mode === 'per_window' ? 'per_window' : undefined,
    );
  }

  return {
    layout: {
      surfaces,
      anchors,
      windowGroup,
      instances: buildInstancesFromAnchors(anchors),
    },
    fallbackCount,
  };
}

/**
 * Safely sanitizes & migrates persisted restaurant customization state (v1 -> v2).
 * Idempotent: running twice produces identical output. Unknown/missing IDs
 * gracefully fall back to valid defaults without losing ownership or currency.
 */
export function sanitizeCustomizationState(
  raw: unknown,
): RestaurantCustomizationState {
  const defaults = createInitialCustomizationState();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const parsed = raw as Partial<RestaurantCustomizationState>;
  const sourceVersion =
    typeof parsed.schemaVersion === 'number' && Number.isFinite(parsed.schemaVersion)
      ? parsed.schemaVersion
      : 1;

  const ownedSet = new Set<string>(getDefaultOwnedCustomizationIds());
  if (Array.isArray(parsed.ownedItemIds)) {
    for (const id of parsed.ownedItemIds) {
      if (typeof id === 'string' && id in RESTAURANT_CATALOG_BY_ID) {
        ownedSet.add(id);
      }
    }
  }

  const sanitizedSaved = sanitizeLayoutAgainstOwned(
    parsed.savedLayout,
    ownedSet,
    sourceVersion,
  ).layout;

  const rawPresets = Array.isArray(parsed.presets) ? parsed.presets : [];
  const presets = ([0, 1, 2] as const).map((slotIndex) => {
    const rawSlot = rawPresets[slotIndex] as
      | Partial<LayoutPresetSlot>
      | undefined;
    const defaultName = DEFAULT_PRESET_NAMES[slotIndex];
    const cleanName =
      typeof rawSlot?.name === 'string' && rawSlot.name.trim().length > 0
        ? rawSlot.name.trim().slice(0, 28)
        : defaultName;
    const hasLayout =
      rawSlot?.layout !== null &&
      rawSlot?.layout !== undefined &&
      typeof rawSlot.layout === 'object';
    const layout = hasLayout
      ? sanitizeLayoutAgainstOwned(rawSlot!.layout, ownedSet, sourceVersion).layout
      : slotIndex === 0 && !rawSlot
        ? cloneRestaurantLayout(sanitizedSaved)
        : null;
    const updatedAtIso =
      typeof rawSlot?.updatedAtIso === 'string' ? rawSlot.updatedAtIso : null;
    return {
      slotIndex,
      name: cleanName,
      layout,
      updatedAtIso,
    };
  }) as [LayoutPresetSlot, LayoutPresetSlot, LayoutPresetSlot];

  const activePresetSlot =
    parsed.activePresetSlot === 0 ||
    parsed.activePresetSlot === 1 ||
    parsed.activePresetSlot === 2
      ? parsed.activePresetSlot
      : null;

  return {
    schemaVersion: CUSTOMIZATION_SCHEMA_VERSION,
    ownedItemIds: Array.from(ownedSet),
    savedLayout: sanitizedSaved,
    presets,
    activePresetSlot,
  };
}

export function createDraftFromSaved(
  state: RestaurantCustomizationState,
): CustomizationDraftState {
  return {
    layout: cloneRestaurantLayout(state.savedLayout),
    preview: null,
    activePresetSlot: state.activePresetSlot,
  };
}

export function areLayoutsEqual(
  a: RestaurantLayoutData,
  b: RestaurantLayoutData,
): boolean {
  if (
    a.surfaces.wall !== b.surfaces.wall ||
    a.surfaces.floor !== b.surfaces.floor ||
    a.surfaces.counter !== b.surfaces.counter
  ) {
    return false;
  }
  if (
    a.windowGroup.mode !== b.windowGroup.mode ||
    a.windowGroup.linkedItemId !== b.windowGroup.linkedItemId
  ) {
    return false;
  }
  for (const anchor of RESTAURANT_ANCHORS) {
    if ((a.anchors[anchor.id] ?? null) !== (b.anchors[anchor.id] ?? null)) {
      return false;
    }
  }
  return true;
}

export function isDraftDirty(
  state: RestaurantCustomizationState,
  draft: CustomizationDraftState,
): boolean {
  return !areLayoutsEqual(state.savedLayout, draft.layout);
}

/**
 * Returns the live layout to render in the restaurant, overlaying any active
 * temporary preview on top of the current draft without mutating draft or saved state.
 */
export function resolveRenderedLayout(
  draft: CustomizationDraftState,
): RestaurantLayoutData {
  if (!draft.preview) {
    return draft.layout;
  }
  const { target, itemId } = draft.preview;
  if (!canPlaceItemOnTarget(itemId, target, draft.layout)) {
    return draft.layout;
  }
  if (target.kind === 'surface') {
    return {
      ...draft.layout,
      surfaces: {
        ...draft.layout.surfaces,
        [target.surface]: itemId,
      },
    };
  }
  if (target.kind === 'window_group') {
    const nextAnchors: Record<string, string | null> = { ...draft.layout.anchors };
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      nextAnchors[bayId] = itemId;
    }
    return {
      surfaces: draft.layout.surfaces,
      anchors: nextAnchors,
      windowGroup: {
        mode: 'linked_all',
        linkedItemId: itemId,
      },
      instances: buildInstancesFromAnchors(nextAnchors),
    };
  }
  const nextAnchors: Record<string, string | null> = {
    ...draft.layout.anchors,
    [target.anchorId]: itemId,
  };
  return {
    surfaces: draft.layout.surfaces,
    anchors: nextAnchors,
    windowGroup: isWindowBayAnchorId(target.anchorId)
      ? inferWindowGroupFromAnchors(nextAnchors, 'per_window')
      : draft.layout.windowGroup,
    instances: buildInstancesFromAnchors(nextAnchors),
  };
}

export function getEquippedItemForTarget(
  layout: RestaurantLayoutData,
  target: CustomizationTarget,
): string | null {
  if (target.kind === 'surface') {
    return layout.surfaces[target.surface];
  }
  if (target.kind === 'window_group') {
    const first = layout.anchors[WINDOW_BAY_ANCHOR_IDS[0]] ?? null;
    const allMatch = WINDOW_BAY_ANCHOR_IDS.every(
      (id) => (layout.anchors[id] ?? null) === first,
    );
    return allMatch ? first : null;
  }
  return layout.anchors[target.anchorId] ?? null;
}

export function getItemPresentationStatus(
  itemId: string,
  target: CustomizationTarget,
  state: RestaurantCustomizationState,
  draft: CustomizationDraftState,
): ItemPresentationStatus {
  if (
    draft.preview &&
    draft.preview.itemId === itemId &&
    targetsMatch(draft.preview.target, target)
  ) {
    return 'previewing';
  }
  const equippedAtTarget = getEquippedItemForTarget(draft.layout, target);
  if (equippedAtTarget === itemId) {
    return 'equipped';
  }
  const def = getCatalogItemById(itemId);
  if (def?.isDefault) {
    return 'default';
  }
  if (state.ownedItemIds.includes(itemId)) {
    return 'owned';
  }
  return 'unowned';
}

export function targetsMatch(
  a: CustomizationTarget | null,
  b: CustomizationTarget | null,
): boolean {
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  if (a.kind === 'window_group' && b.kind === 'window_group') return true;
  if (a.kind === 'surface' && b.kind === 'surface') {
    return a.surface === b.surface;
  }
  if (a.kind === 'anchor' && b.kind === 'anchor') {
    return a.anchorId === b.anchorId;
  }
  return false;
}

export function setWindowGroupModeInDraft(
  draft: CustomizationDraftState,
  mode: WindowTreatmentApplyMode,
): CustomizationDraftState {
  if (mode === 'linked_all') {
    // Sync all 3 bays to the first occupied bay (or null if none) when re-linking
    const preferredItem =
      draft.layout.windowGroup.linkedItemId ??
      draft.layout.anchors.window_bay_center ??
      draft.layout.anchors.window_bay_left ??
      draft.layout.anchors.window_bay_right ??
      null;
    const nextAnchors: Record<string, string | null> = { ...draft.layout.anchors };
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      nextAnchors[bayId] = preferredItem;
    }
    return {
      ...draft,
      preview: null,
      layout: {
        surfaces: { ...draft.layout.surfaces },
        anchors: nextAnchors,
        windowGroup: {
          mode: 'linked_all',
          linkedItemId: preferredItem,
        },
        instances: buildInstancesFromAnchors(nextAnchors),
      },
    };
  }

  return {
    ...draft,
    preview: null,
    layout: {
      surfaces: { ...draft.layout.surfaces },
      anchors: { ...draft.layout.anchors },
      windowGroup: {
        mode: 'per_window',
        linkedItemId: null,
      },
      instances: buildInstancesFromAnchors(draft.layout.anchors),
    },
  };
}

export function applyPreviewToDraft(
  draft: CustomizationDraftState,
  target: CustomizationTarget,
  itemId: string,
): CustomizationDraftState {
  if (!canPlaceItemOnTarget(itemId, target, draft.layout)) {
    return draft;
  }
  return {
    ...draft,
    preview: { target, itemId },
  };
}

export function clearPreviewFromDraft(
  draft: CustomizationDraftState,
): CustomizationDraftState {
  if (!draft.preview) return draft;
  return {
    ...draft,
    preview: null,
  };
}

/**
 * Equips an already-owned item onto the selected target inside the unsaved draft.
 * Supports surfaces, individual anchors, and the linked 3-window group.
 * Clears any active preview. Never modifies savedLayout or currency.
 */
export function equipItemInDraft(
  state: RestaurantCustomizationState,
  draft: CustomizationDraftState,
  target: CustomizationTarget,
  itemId: string,
): CustomizationDraftState {
  if (!state.ownedItemIds.includes(itemId)) {
    return draft;
  }
  if (!canPlaceItemOnTarget(itemId, target, draft.layout)) {
    return draft;
  }
  if (target.kind === 'surface') {
    const anchors = { ...draft.layout.anchors };
    return {
      layout: {
        surfaces: {
          ...draft.layout.surfaces,
          [target.surface]: itemId,
        },
        anchors,
        windowGroup: { ...draft.layout.windowGroup },
        instances: buildInstancesFromAnchors(anchors),
      },
      preview: null,
      activePresetSlot: draft.activePresetSlot,
    };
  }

  if (target.kind === 'window_group') {
    const nextAnchors: Record<string, string | null> = { ...draft.layout.anchors };
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      nextAnchors[bayId] = itemId;
    }
    return {
      layout: {
        surfaces: { ...draft.layout.surfaces },
        anchors: nextAnchors,
        windowGroup: {
          mode: 'linked_all',
          linkedItemId: itemId,
        },
        instances: buildInstancesFromAnchors(nextAnchors),
      },
      preview: null,
      activePresetSlot: draft.activePresetSlot,
    };
  }

  const nextAnchors: Record<string, string | null> = {
    ...draft.layout.anchors,
    [target.anchorId]: itemId,
  };
  const nextWindowGroup = isWindowBayAnchorId(target.anchorId)
    ? inferWindowGroupFromAnchors(nextAnchors, 'per_window')
    : { ...draft.layout.windowGroup };

  return {
    layout: {
      surfaces: { ...draft.layout.surfaces },
      anchors: nextAnchors,
      windowGroup: nextWindowGroup,
      instances: buildInstancesFromAnchors(nextAnchors),
    },
    preview: null,
    activePresetSlot: draft.activePresetSlot,
  };
}

/**
 * Unequips an anchor (or all 3 linked windows), or resets a global surface to its default.
 */
export function unequipTargetInDraft(
  draft: CustomizationDraftState,
  target: CustomizationTarget,
): CustomizationDraftState {
  if (target.kind === 'surface') {
    const anchors = { ...draft.layout.anchors };
    return {
      layout: {
        surfaces: {
          ...draft.layout.surfaces,
          [target.surface]: DEFAULT_SURFACE_ITEMS[target.surface],
        },
        anchors,
        windowGroup: { ...draft.layout.windowGroup },
        instances: buildInstancesFromAnchors(anchors),
      },
      preview: null,
      activePresetSlot: draft.activePresetSlot,
    };
  }

  if (target.kind === 'window_group') {
    const nextAnchors: Record<string, string | null> = { ...draft.layout.anchors };
    for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
      nextAnchors[bayId] = null;
    }
    return {
      layout: {
        surfaces: { ...draft.layout.surfaces },
        anchors: nextAnchors,
        windowGroup: {
          mode: 'linked_all',
          linkedItemId: null,
        },
        instances: buildInstancesFromAnchors(nextAnchors),
      },
      preview: null,
      activePresetSlot: draft.activePresetSlot,
    };
  }

  if (!(target.anchorId in RESTAURANT_ANCHORS_BY_ID)) {
    return draft;
  }

  const nextAnchors: Record<string, string | null> = {
    ...draft.layout.anchors,
    [target.anchorId]: null,
  };

  const nextWindowGroup = isWindowBayAnchorId(target.anchorId)
    ? inferWindowGroupFromAnchors(nextAnchors, 'per_window')
    : { ...draft.layout.windowGroup };

  const nextLayout: RestaurantLayoutData = {
    surfaces: { ...draft.layout.surfaces },
    anchors: nextAnchors,
    windowGroup: nextWindowGroup,
    instances: buildInstancesFromAnchors(nextAnchors),
  };

  let nextPreview = draft.preview;
  if (nextPreview && targetsMatch(nextPreview.target, target)) {
    nextPreview = null;
  } else if (
    nextPreview &&
    nextPreview.target.kind === 'anchor' &&
    !isAnchorActiveInLayout(nextPreview.target.anchorId, nextLayout)
  ) {
    nextPreview = null;
  }

  return {
    layout: nextLayout,
    preview: nextPreview,
    activePresetSlot: draft.activePresetSlot,
  };
}

export function resetDraftToDefaults(
  draft: CustomizationDraftState,
): CustomizationDraftState {
  return {
    layout: createDefaultRestaurantLayout(),
    preview: null,
    activePresetSlot: draft.activePresetSlot,
  };
}

/**
 * Atomic Buy & Equip transaction using existing Taka currency.
 * - Purchasing a window treatment while targeting `window_group` charges ONCE
 *   and applies cleanly across all 3 storefront window bays!
 * - Deducts currency exactly once using integer paisa arithmetic.
 * - Guards against duplicate purchase (already_owned) and insufficient funds.
 * - Persists permanent ownership in `customization.ownedItemIds` immediately,
 *   while equipping into `draft` (so discarding layout edits preserves ownership).
 */
export function purchaseAndEquipCustomizationItem(
  money: number,
  customization: RestaurantCustomizationState,
  draft: CustomizationDraftState,
  target: CustomizationTarget,
  itemId: string,
): CustomizationPurchaseResult {
  const item = getCatalogItemById(itemId);
  if (!item) {
    return {
      ok: false,
      reason: 'unknown_item',
      money,
      spent: 0,
      customization,
      draft,
      message: 'That decoration could not be found.',
    };
  }

  if (!canPlaceItemOnTarget(itemId, target, draft.layout)) {
    return {
      ok: false,
      reason: 'incompatible_target',
      money,
      spent: 0,
      customization,
      draft,
      message: `${item.displayName} cannot be placed on that spot.`,
    };
  }

  if (customization.ownedItemIds.includes(itemId)) {
    const equippedDraft = equipItemInDraft(customization, draft, target, itemId);
    return {
      ok: false,
      reason: 'already_owned',
      money,
      spent: 0,
      customization,
      draft: equippedDraft,
      message: `${item.displayName} is already owned — equipped at no extra charge.`,
    };
  }

  const pricePaisa = toPaisa(item.price);
  const balancePaisa = toPaisa(money);
  if (balancePaisa < pricePaisa) {
    const shortfall = roundCurrency((pricePaisa - balancePaisa) / 100);
    return {
      ok: false,
      reason: 'insufficient_funds',
      money,
      spent: 0,
      customization,
      draft,
      message: `Need ৳${shortfall.toFixed(2)} more to buy ${item.displayName}.`,
    };
  }

  const nextMoney = roundCurrency((balancePaisa - pricePaisa) / 100);
  const nextCustomization: RestaurantCustomizationState = {
    ...customization,
    ownedItemIds: [...customization.ownedItemIds, itemId],
  };
  const nextDraft = equipItemInDraft(nextCustomization, draft, target, itemId);

  const scopeSuffix =
    target.kind === 'window_group' ? ' across all 3 windows!' : '!';

  return {
    ok: true,
    money: nextMoney,
    spent: item.price,
    customization: nextCustomization,
    draft: nextDraft,
    message: `Purchased & equipped ${item.displayName}${scopeSuffix}`,
  };
}

export function commitDraftToSavedLayout(
  customization: RestaurantCustomizationState,
  draft: CustomizationDraftState,
): {
  readonly customization: RestaurantCustomizationState;
  readonly draft: CustomizationDraftState;
} {
  const cleanLayout = cloneRestaurantLayout(draft.layout);
  const nextCustomization: RestaurantCustomizationState = {
    ...customization,
    savedLayout: cleanLayout,
    activePresetSlot: draft.activePresetSlot,
  };
  return {
    customization: nextCustomization,
    draft: {
      layout: cloneRestaurantLayout(cleanLayout),
      preview: null,
      activePresetSlot: draft.activePresetSlot,
    },
  };
}

export function saveDraftToPresetSlot(
  customization: RestaurantCustomizationState,
  draft: CustomizationDraftState,
  slotIndex: 0 | 1 | 2,
  name: string,
  nowIso: string = new Date().toISOString(),
): {
  readonly customization: RestaurantCustomizationState;
  readonly draft: CustomizationDraftState;
} {
  const trimmedName =
    name.trim().slice(0, 28) || DEFAULT_PRESET_NAMES[slotIndex];
  const nextPresets = customization.presets.map((slot) =>
    slot.slotIndex === slotIndex
      ? {
          slotIndex,
          name: trimmedName,
          layout: cloneRestaurantLayout(draft.layout),
          updatedAtIso: nowIso,
        }
      : slot,
  ) as [LayoutPresetSlot, LayoutPresetSlot, LayoutPresetSlot];

  return {
    customization: {
      ...customization,
      presets: nextPresets,
      activePresetSlot: slotIndex,
    },
    draft: {
      ...draft,
      preview: null,
      activePresetSlot: slotIndex,
    },
  };
}

export function renamePresetSlot(
  customization: RestaurantCustomizationState,
  slotIndex: 0 | 1 | 2,
  name: string,
): RestaurantCustomizationState {
  const trimmedName =
    name.trim().slice(0, 28) || DEFAULT_PRESET_NAMES[slotIndex];
  const nextPresets = customization.presets.map((slot) =>
    slot.slotIndex === slotIndex ? { ...slot, name: trimmedName } : slot,
  ) as [LayoutPresetSlot, LayoutPresetSlot, LayoutPresetSlot];

  return {
    ...customization,
    presets: nextPresets,
  };
}

export function applyPresetSlotToDraft(
  customization: RestaurantCustomizationState,
  draft: CustomizationDraftState,
  slotIndex: 0 | 1 | 2,
): PresetApplyResult {
  const slot = customization.presets[slotIndex];
  if (!slot.layout) {
    return {
      ok: false,
      draft,
      fallbackCount: 0,
      message: `"${slot.name}" is empty — save a layout into it first.`,
    };
  }

  const ownedSet = new Set(customization.ownedItemIds);
  const { layout, fallbackCount } = sanitizeLayoutAgainstOwned(
    slot.layout,
    ownedSet,
    customization.schemaVersion,
  );

  const nextDraft: CustomizationDraftState = {
    layout,
    preview: null,
    activePresetSlot: slotIndex,
  };

  return {
    ok: true,
    draft: nextDraft,
    fallbackCount,
    message:
      fallbackCount > 0
        ? `Loaded "${slot.name}" (${fallbackCount} unavailable item${fallbackCount === 1 ? '' : 's'} restored to default).`
        : `Loaded layout "${slot.name}".`,
  };
}
