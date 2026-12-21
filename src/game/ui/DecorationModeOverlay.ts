import { formatTaka } from '../day/economy';
import type { RestaurantAssetLoader } from '../customization/RestaurantAssetLoader';
import {
  applyPresetSlotToDraft,
  applyPreviewToDraft,
  clearPreviewFromDraft,
  commitDraftToSavedLayout,
  createDraftFromSaved,
  equipItemInDraft,
  getEquippedItemForTarget,
  getItemPresentationStatus,
  isDraftDirty,
  purchaseAndEquipCustomizationItem,
  renamePresetSlot,
  resetDraftToDefaults,
  resolveRenderedLayout,
  saveDraftToPresetSlot,
  setWindowGroupModeInDraft,
  unequipTargetInDraft,
} from '../customization/customizationManager';
import type {
  CustomizationCategoryId,
  CustomizationDraftState,
  CustomizationItemDef,
  CustomizationTarget,
  RestaurantCustomizationState,
  RestaurantLayoutData,
} from '../customization/customizationTypes';
import {
  getAnchorById,
  getAnchorsForCategory,
  getCategoryForTarget,
  getDefaultTargetForCategory,
  isAnchorActiveInLayout,
  SURFACE_REGIONS_BY_TYPE,
} from '../customization/restaurantAnchors';
import {
  CUSTOMIZATION_CATEGORIES,
  CUSTOMIZATION_CATEGORY_BY_ID,
  getCatalogItemById,
  getCatalogItemsForCategory,
} from '../customization/restaurantCatalog';
import { uiSound } from '../utils/audio';

export interface DecorationModeCallbacks {
  readonly getMoney: () => number;
  readonly getCustomizationState: () => RestaurantCustomizationState;
  readonly onRenderLiveLayout: (layout: RestaurantLayoutData) => void;
  readonly onSelectionChanged: (
    target: CustomizationTarget | null,
    category: CustomizationCategoryId | null,
  ) => void;
  readonly onPurchaseCommitted: (
    nextMoney: number,
    nextCustomization: RestaurantCustomizationState,
  ) => void;
  readonly onSavedLayoutCommitted: (
    nextCustomization: RestaurantCustomizationState,
  ) => void;
  readonly onPresetsUpdated: (
    nextCustomization: RestaurantCustomizationState,
  ) => void;
  readonly onLayoutMetricsChanged?: () => void;
  readonly onExitDecorationMode: () => void;
}

/**
 * Interactive DOM overlay for Task 017 Live Restaurant Customisation.
 * Floats cleanly over the live Phaser restaurant canvas without obscuring the room:
 * - Blocks click-through strictly on UI panels while letting room clicks pass straight to Phaser.
 * - Adapts seamlessly between desktop (Reference A horizontal card shelf + left category rail)
 *   and mobile viewports (compact collapsible bottom sheet + horizontal category bar).
 * - Strictly separates temporary preview, unsaved draft, confirmed ownership, and saved layouts.
 */
export class DecorationModeOverlay {
  private readonly callbacks: DecorationModeCallbacks;
  private readonly assetLoader: RestaurantAssetLoader;

  private readonly root: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly contextTitleEl: HTMLSpanElement;
  private readonly contextHintEl: HTMLSpanElement;
  private readonly moneyValueEl: HTMLSpanElement;
  private readonly saveBtn: HTMLButtonElement;
  private readonly toggleShelfBtn: HTMLButtonElement;
  private readonly previewStripEl: HTMLDivElement;
  private readonly previewTextEl: HTMLSpanElement;
  private readonly collapsedBarEl: HTMLDivElement;
  private readonly shelfShellEl: HTMLDivElement;
  private readonly categoryRailEl: HTMLDivElement;
  private readonly shelfHeadingEl: HTMLSpanElement;
  private readonly anchorSwitcherEl: HTMLDivElement;
  private readonly cardsRailEl: HTMLDivElement;
  private readonly presetsModalBackdrop: HTMLDivElement;
  private readonly presetListEl: HTMLDivElement;
  private readonly unsavedModalBackdrop: HTMLDivElement;

  private isOpen = false;
  private shelfExpanded = true;
  private activeCategory: CustomizationCategoryId = 'walls';
  private selectedTarget: CustomizationTarget = {
    kind: 'surface',
    surface: 'wall',
  };
  private draft: CustomizationDraftState | null = null;
  private purchaseInFlight = false;
  private pendingOverwriteSlot: 0 | 1 | 2 | null = null;
  private toastTimer?: number;
  private readonly itemThumbCache = new Map<string, string>();
  private lastStageShelfOpen = false;
  private readonly keydownHandler: (e: KeyboardEvent) => void;

  public constructor(
    assetLoader: RestaurantAssetLoader,
    callbacks: DecorationModeCallbacks,
  ) {
    this.assetLoader = assetLoader;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.id = 'decoration-mode-overlay';
    this.root.className = 'is-hidden';
    this.root.setAttribute('role', 'region');
    this.root.setAttribute('aria-label', 'Restaurant Decoration Mode');

    // ---- Top Bar ----
    const topbar = document.createElement('div');
    topbar.className = 'dm-topbar';
    this.blockPointerLeak(topbar);

    const topLeft = document.createElement('div');
    topLeft.className = 'dm-top-left';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'dm-btn dm-btn-back';
    backBtn.dataset.testid = 'dm-exit-btn';
    backBtn.textContent = '← Exit';
    backBtn.addEventListener('click', () => this.requestExit());

    this.toggleShelfBtn = document.createElement('button');
    this.toggleShelfBtn.type = 'button';
    this.toggleShelfBtn.className = 'dm-btn dm-btn-subtle';
    this.toggleShelfBtn.dataset.testid = 'dm-toggle-shelf-btn';
    this.toggleShelfBtn.textContent = 'Hide Shelf';
    this.toggleShelfBtn.addEventListener('click', () => {
      uiSound.playTap();
      this.setShelfExpanded(!this.shelfExpanded);
    });

    topLeft.append(backBtn, this.toggleShelfBtn);

    const topCenter = document.createElement('div');
    topCenter.className = 'dm-top-center';

    const contextBanner = document.createElement('div');
    contextBanner.className = 'dm-context-banner';
    this.contextTitleEl = document.createElement('span');
    this.contextTitleEl.className = 'dm-context-title';
    this.contextHintEl = document.createElement('span');
    this.contextHintEl.className = 'dm-context-hint';
    contextBanner.append(this.contextTitleEl, this.contextHintEl);
    topCenter.append(contextBanner);

    const topRight = document.createElement('div');
    topRight.className = 'dm-top-right';

    const presetsBtn = document.createElement('button');
    presetsBtn.type = 'button';
    presetsBtn.className = 'dm-btn dm-btn-subtle';
    presetsBtn.dataset.testid = 'dm-presets-btn';
    presetsBtn.textContent = 'Layouts (3)';
    presetsBtn.addEventListener('click', () => {
      uiSound.playTap();
      this.openPresetsModal();
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'dm-btn dm-btn-subtle';
    resetBtn.dataset.testid = 'dm-reset-btn';
    resetBtn.title = 'Reset layout to Maple Row defaults';
    resetBtn.innerHTML = '↺ <span class="dm-btn-reset-label">Defaults</span>';
    resetBtn.addEventListener('click', () => this.handleResetDefaults());

    const moneyPlaque = document.createElement('div');
    moneyPlaque.className = 'dm-money-plaque';
    moneyPlaque.dataset.testid = 'dm-money-display';
    const moneySym = document.createElement('span');
    moneySym.className = 'dm-money-symbol';
    moneySym.textContent = '৳';
    this.moneyValueEl = document.createElement('span');
    this.moneyValueEl.textContent = '0.00';
    moneyPlaque.append(moneySym, this.moneyValueEl);

    this.saveBtn = document.createElement('button');
    this.saveBtn.type = 'button';
    this.saveBtn.className = 'dm-btn dm-btn-save';
    this.saveBtn.dataset.testid = 'dm-save-btn';
    this.saveBtn.textContent = 'Save';
    this.saveBtn.addEventListener('click', () => this.handleSaveChanges());

    topRight.append(presetsBtn, resetBtn, moneyPlaque, this.saveBtn);
    topbar.append(topLeft, topCenter, topRight);

    // ---- Non-blocking Toast ----
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'dm-toast';
    this.toastEl.setAttribute('aria-live', 'polite');

    // ---- Bottom Dock (Preview Strip + Collapsed Bar + Reference A Shelf) ----
    const dockWrap = document.createElement('div');
    dockWrap.className = 'dm-dock-wrap';

    this.previewStripEl = document.createElement('div');
    this.previewStripEl.className = 'dm-preview-strip is-hidden';
    this.previewStripEl.dataset.testid = 'dm-preview-strip';
    this.blockPointerLeak(this.previewStripEl);

    this.previewTextEl = document.createElement('span');
    const revertPreviewBtn = document.createElement('button');
    revertPreviewBtn.type = 'button';
    revertPreviewBtn.className = 'dm-btn dm-btn-subtle dm-btn-xs';
    revertPreviewBtn.dataset.testid = 'dm-revert-preview-btn';
    revertPreviewBtn.textContent = 'Revert Preview';
    revertPreviewBtn.addEventListener('click', () => this.handleRevertPreview());
    this.previewStripEl.append(this.previewTextEl, revertPreviewBtn);

    this.collapsedBarEl = document.createElement('div');
    this.collapsedBarEl.className = 'dm-collapsed-bar is-hidden';
    this.blockPointerLeak(this.collapsedBarEl);
    const collapsedHint = document.createElement('span');
    collapsedHint.className = 'dm-collapsed-hint';
    collapsedHint.textContent = 'Tap any wall, floor, counter, or spot to decorate';
    const openShelfBtn = document.createElement('button');
    openShelfBtn.type = 'button';
    openShelfBtn.className = 'dm-btn dm-btn-save dm-btn-xs';
    openShelfBtn.dataset.testid = 'dm-open-shelf-btn';
    openShelfBtn.textContent = 'Open Catalogue';
    openShelfBtn.addEventListener('click', () => {
      uiSound.playTap();
      this.setShelfExpanded(true);
    });
    this.collapsedBarEl.append(collapsedHint, openShelfBtn);

    this.shelfShellEl = document.createElement('div');
    this.shelfShellEl.className = 'dm-shelf-shell';
    this.blockPointerLeak(this.shelfShellEl);

    this.categoryRailEl = document.createElement('div');
    this.categoryRailEl.className = 'dm-category-rail';
    this.categoryRailEl.setAttribute('role', 'tablist');

    const shelfMain = document.createElement('div');
    shelfMain.className = 'dm-shelf-main';

    const shelfHeader = document.createElement('div');
    shelfHeader.className = 'dm-shelf-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'dm-shelf-title-group';
    this.shelfHeadingEl = document.createElement('span');
    this.shelfHeadingEl.className = 'dm-shelf-heading';
    this.anchorSwitcherEl = document.createElement('div');
    this.anchorSwitcherEl.className = 'dm-anchor-switcher';
    titleGroup.append(this.shelfHeadingEl, this.anchorSwitcherEl);

    const shelfControls = document.createElement('div');
    shelfControls.className = 'dm-shelf-controls';
    const closeShelfBtn = document.createElement('button');
    closeShelfBtn.type = 'button';
    closeShelfBtn.className = 'dm-btn dm-btn-subtle dm-btn-xs';
    closeShelfBtn.dataset.testid = 'dm-close-shelf-btn';
    closeShelfBtn.textContent = '▾ Room View';
    closeShelfBtn.addEventListener('click', () => {
      uiSound.playTap();
      this.setShelfExpanded(false);
    });
    shelfControls.append(closeShelfBtn);
    shelfHeader.append(titleGroup, shelfControls);

    this.cardsRailEl = document.createElement('div');
    this.cardsRailEl.className = 'dm-cards-rail';
    this.cardsRailEl.dataset.testid = 'dm-cards-rail';

    shelfMain.append(shelfHeader, this.cardsRailEl);
    this.shelfShellEl.append(this.categoryRailEl, shelfMain);
    dockWrap.append(this.previewStripEl, this.collapsedBarEl, this.shelfShellEl);

    // ---- 3-Slot Named Presets Modal ----
    this.presetsModalBackdrop = document.createElement('div');
    this.presetsModalBackdrop.className = 'dm-modal-backdrop is-hidden';
    this.presetsModalBackdrop.dataset.testid = 'dm-presets-modal';
    this.blockPointerLeak(this.presetsModalBackdrop);

    const presetsCard = document.createElement('div');
    presetsCard.className = 'dm-modal-card';
    const presetsHeader = document.createElement('div');
    presetsHeader.className = 'dm-modal-header';
    const presetsTitle = document.createElement('h2');
    presetsTitle.className = 'dm-modal-title';
    presetsTitle.textContent = 'Saved Restaurant Layouts';
    const presetsClose = document.createElement('button');
    presetsClose.type = 'button';
    presetsClose.className = 'dm-btn dm-btn-subtle dm-btn-xs';
    presetsClose.textContent = '✕ Close';
    presetsClose.addEventListener('click', () => this.closePresetsModal());
    presetsHeader.append(presetsTitle, presetsClose);

    const presetsDesc = document.createElement('p');
    presetsDesc.className = 'dm-modal-body';
    presetsDesc.textContent =
      'Save up to three named looks for your restaurant and switch freely between them. Your owned collection stays shared across every layout.';

    this.presetListEl = document.createElement('div');
    this.presetListEl.className = 'dm-preset-list';
    presetsCard.append(presetsHeader, presetsDesc, this.presetListEl);
    this.presetsModalBackdrop.append(presetsCard);

    // ---- Unsaved Changes Confirmation Modal ----
    this.unsavedModalBackdrop = document.createElement('div');
    this.unsavedModalBackdrop.className = 'dm-modal-backdrop is-hidden';
    this.unsavedModalBackdrop.dataset.testid = 'dm-unsaved-modal';
    this.blockPointerLeak(this.unsavedModalBackdrop);

    const unsavedCard = document.createElement('div');
    unsavedCard.className = 'dm-modal-card';
    const unsavedTitle = document.createElement('h2');
    unsavedTitle.className = 'dm-modal-title';
    unsavedTitle.textContent = 'Unsaved Layout Changes';
    const unsavedBody = document.createElement('p');
    unsavedBody.className = 'dm-modal-body';
    unsavedBody.textContent =
      'You have unsaved changes to your restaurant layout. Confirmed purchases always remain in your owned collection even if you discard layout edits.';
    const unsavedActions = document.createElement('div');
    unsavedActions.className = 'dm-modal-actions';

    const continueBtn = document.createElement('button');
    continueBtn.type = 'button';
    continueBtn.className = 'dm-btn dm-btn-subtle';
    continueBtn.dataset.testid = 'dm-continue-btn';
    continueBtn.textContent = 'Continue Decorating';
    continueBtn.addEventListener('click', () => {
      uiSound.playTap();
      this.unsavedModalBackdrop.classList.add('is-hidden');
    });

    const discardBtn = document.createElement('button');
    discardBtn.type = 'button';
    discardBtn.className = 'dm-btn dm-btn-danger';
    discardBtn.dataset.testid = 'dm-discard-btn';
    discardBtn.textContent = 'Discard Layout';
    discardBtn.addEventListener('click', () => this.handleDiscardAndExit());

    const saveExitBtn = document.createElement('button');
    saveExitBtn.type = 'button';
    saveExitBtn.className = 'dm-btn dm-btn-save';
    saveExitBtn.dataset.testid = 'dm-save-exit-btn';
    saveExitBtn.textContent = 'Save & Exit';
    saveExitBtn.addEventListener('click', () => {
      this.handleSaveChanges();
      this.finishExit();
    });

    unsavedActions.append(continueBtn, discardBtn, saveExitBtn);
    unsavedCard.append(unsavedTitle, unsavedBody, unsavedActions);
    this.unsavedModalBackdrop.append(unsavedCard);

    this.root.append(
      topbar,
      this.toastEl,
      dockWrap,
      this.presetsModalBackdrop,
      this.unsavedModalBackdrop,
    );

    const mountTarget = document.getElementById('game-root') ?? document.body;
    mountTarget.appendChild(this.root);

    this.keydownHandler = (e: KeyboardEvent) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!this.presetsModalBackdrop.classList.contains('is-hidden')) {
          this.closePresetsModal();
        } else if (!this.unsavedModalBackdrop.classList.contains('is-hidden')) {
          this.unsavedModalBackdrop.classList.add('is-hidden');
        } else if (this.draft?.preview) {
          this.handleRevertPreview();
        } else {
          this.requestExit();
        }
      }
    };
    window.addEventListener('keydown', this.keydownHandler, true);
  }

  public isVisible(): boolean {
    return this.isOpen;
  }

  public open(initialTarget?: CustomizationTarget): void {
    const customization = this.callbacks.getCustomizationState();
    this.draft = createDraftFromSaved(customization);
    this.isOpen = true;
    this.pendingOverwriteSlot = null;
    this.presetsModalBackdrop.classList.add('is-hidden');
    this.unsavedModalBackdrop.classList.add('is-hidden');

    if (initialTarget) {
      this.selectedTarget = initialTarget;
      this.activeCategory =
        getCategoryForTarget(initialTarget) ?? 'walls';
      this.shelfExpanded = true;
    } else {
      this.selectedTarget = { kind: 'surface', surface: 'wall' };
      this.activeCategory = 'walls';
      // On narrow mobile screens, start collapsed so the player admires & taps the live room first!
      this.shelfExpanded = window.innerWidth > 768;
    }

    this.root.classList.remove('is-hidden');
    this.syncStageMetrics();
    this.syncLiveSceneAndUi();
    void this.preloadCurrentCategory();
  }

  /**
   * Called when the player taps/clicks a surface or anchor directly in the live Phaser room.
   */
  public handleSceneTargetSelected(target: CustomizationTarget): void {
    if (!this.isOpen || !this.draft) return;
    // Switching target clears any temporary unowned preview so it never leaks
    if (this.draft.preview) {
      this.draft = clearPreviewFromDraft(this.draft);
    }
    this.selectedTarget = target;
    const cat = getCategoryForTarget(target);
    if (cat) {
      this.activeCategory = cat;
    }
    this.shelfExpanded = true;
    this.syncStageMetrics();
    this.syncLiveSceneAndUi();
    void this.preloadCurrentCategory();
  }

  public requestExit(): void {
    if (!this.isOpen || !this.draft) return;
    uiSound.playTap();
    const customization = this.callbacks.getCustomizationState();
    if (isDraftDirty(customization, this.draft)) {
      this.unsavedModalBackdrop.classList.remove('is-hidden');
      return;
    }
    // Discard any active temporary preview cleanly before exiting
    this.handleDiscardAndExit();
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.keydownHandler, true);
    if (this.toastTimer !== undefined) {
      window.clearTimeout(this.toastTimer);
    }
    this.setStageShelfClass(false);
    this.root.remove();
  }

  private handleDiscardAndExit(): void {
    uiSound.playTap();
    const customization = this.callbacks.getCustomizationState();
    this.draft = createDraftFromSaved(customization);
    this.callbacks.onRenderLiveLayout(customization.savedLayout);
    this.finishExit();
  }

  private finishExit(): void {
    this.isOpen = false;
    this.draft = null;
    this.presetsModalBackdrop.classList.add('is-hidden');
    this.unsavedModalBackdrop.classList.add('is-hidden');
    this.root.classList.add('is-hidden');
    this.syncStageMetrics();
    this.callbacks.onSelectionChanged(null, null);
    this.callbacks.onExitDecorationMode();
  }

  private setShelfExpanded(expanded: boolean): void {
    this.shelfExpanded = expanded;
    if (!expanded && this.draft?.preview) {
      // Closing the catalogue clears temporary preview so it never accidentally persists
      this.draft = clearPreviewFromDraft(this.draft);
    }
    this.syncStageMetrics();
    this.syncLiveSceneAndUi();
  }

  private syncStageMetrics(): void {
    const shouldReserve = this.isOpen && this.shelfExpanded;
    this.setStageShelfClass(shouldReserve);
  }

  private setStageShelfClass(open: boolean): void {
    const gameRoot = document.getElementById('game-root');
    if (gameRoot) {
      gameRoot.classList.toggle('dm-stage-shelf-open', open);
    }
    if (open !== this.lastStageShelfOpen) {
      this.lastStageShelfOpen = open;
      this.callbacks.onLayoutMetricsChanged?.();
    }
  }

  private selectCategory(category: CustomizationCategoryId): void {
    if (!this.draft) return;
    uiSound.playTap();
    if (this.draft.preview) {
      this.draft = clearPreviewFromDraft(this.draft);
    }
    this.activeCategory = category;
    this.selectedTarget = getDefaultTargetForCategory(category, this.draft.layout);
    this.syncLiveSceneAndUi();
    void this.preloadCurrentCategory();
  }

  private selectAnchor(anchorId: string): void {
    if (!this.draft) return;
    uiSound.playTap();
    if (this.draft.preview) {
      this.draft = clearPreviewFromDraft(this.draft);
    }
    if (this.activeCategory === 'windows') {
      this.draft = setWindowGroupModeInDraft(this.draft, 'per_window');
    }
    this.selectedTarget = { kind: 'anchor', anchorId };
    this.syncLiveSceneAndUi();
  }

  private selectLinkedWindowsGroup(): void {
    if (!this.draft) return;
    uiSound.playTap();
    if (this.draft.preview) {
      this.draft = clearPreviewFromDraft(this.draft);
    }
    this.draft = setWindowGroupModeInDraft(this.draft, 'linked_all');
    this.selectedTarget = { kind: 'window_group' };
    this.syncLiveSceneAndUi();
  }

  private handlePreviewItem(item: CustomizationItemDef): void {
    if (!this.draft) return;
    uiSound.playTap();
    this.draft = applyPreviewToDraft(this.draft, this.selectedTarget, item.id);
    this.syncLiveSceneAndUi();
  }

  private handleRevertPreview(): void {
    if (!this.draft) return;
    uiSound.playTap();
    this.draft = clearPreviewFromDraft(this.draft);
    this.syncLiveSceneAndUi();
  }

  private handleEquipItem(item: CustomizationItemDef): void {
    if (!this.draft) return;
    const customization = this.callbacks.getCustomizationState();
    this.draft = equipItemInDraft(
      customization,
      this.draft,
      this.selectedTarget,
      item.id,
    );
    uiSound.playTap();
    this.showToast(
      this.selectedTarget.kind === 'window_group'
        ? `Equipped ${item.displayName} across all 3 windows`
        : `Equipped ${item.displayName}`,
    );
    this.syncLiveSceneAndUi();
  }

  private handleUnequipTarget(): void {
    if (!this.draft) return;
    this.draft = unequipTargetInDraft(this.draft, this.selectedTarget);
    uiSound.playTap();
    this.showToast(
      this.selectedTarget.kind === 'surface'
        ? 'Restored default surface'
        : this.selectedTarget.kind === 'window_group'
          ? 'Cleared all 3 windows'
          : 'Removed item from slot',
    );
    this.syncLiveSceneAndUi();
  }

  private handleBuyAndEquip(item: CustomizationItemDef): void {
    if (!this.draft || this.purchaseInFlight) return;
    this.purchaseInFlight = true;
    try {
      const money = this.callbacks.getMoney();
      const customization = this.callbacks.getCustomizationState();
      const result = purchaseAndEquipCustomizationItem(
        money,
        customization,
        this.draft,
        this.selectedTarget,
        item.id,
      );

      this.draft = result.draft;
      if (result.ok) {
        uiSound.playEquipmentPurchase();
        this.callbacks.onPurchaseCommitted(result.money, result.customization);
        this.showToast(result.message);
      } else {
        uiSound.playInvalidAction();
        this.showToast(result.message);
      }
      this.syncLiveSceneAndUi();
    } finally {
      this.purchaseInFlight = false;
    }
  }

  private handleSaveChanges(): void {
    if (!this.draft) return;
    const customization = this.callbacks.getCustomizationState();
    const committed = commitDraftToSavedLayout(customization, this.draft);
    this.draft = committed.draft;
    uiSound.playServeComplete(true);
    this.callbacks.onSavedLayoutCommitted(committed.customization);
    this.showToast('Restaurant appearance saved!');
    this.syncLiveSceneAndUi();
  }

  private handleResetDefaults(): void {
    if (!this.draft) return;
    uiSound.playTap();
    this.draft = resetDraftToDefaults(this.draft);
    this.showToast('Reset draft to Maple Row defaults (click Save to keep)');
    this.syncLiveSceneAndUi();
  }

  private openPresetsModal(): void {
    this.pendingOverwriteSlot = null;
    this.renderPresetsModal();
    this.presetsModalBackdrop.classList.remove('is-hidden');
  }

  private closePresetsModal(): void {
    this.pendingOverwriteSlot = null;
    this.presetsModalBackdrop.classList.add('is-hidden');
  }

  private renderPresetsModal(): void {
    const customization = this.callbacks.getCustomizationState();
    this.presetListEl.innerHTML = '';

    for (const slot of customization.presets) {
      const row = document.createElement('div');
      const isActive =
        (this.draft?.activePresetSlot ?? customization.activePresetSlot) ===
        slot.slotIndex;
      row.className = `dm-preset-row${isActive ? ' is-active' : ''}`;
      row.dataset.testid = `dm-preset-slot-${slot.slotIndex}`;

      const top = document.createElement('div');
      top.className = 'dm-preset-top';

      const slotTag = document.createElement('span');
      slotTag.className = 'dm-preset-slot-num';
      slotTag.textContent = `Slot ${slot.slotIndex + 1}`;

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.maxLength = 28;
      nameInput.className = 'dm-preset-input';
      nameInput.dataset.testid = `dm-preset-name-${slot.slotIndex}`;
      nameInput.value = slot.name;
      nameInput.setAttribute('aria-label', `Preset ${slot.slotIndex + 1} name`);
      nameInput.addEventListener('change', () => {
        const updated = renamePresetSlot(
          this.callbacks.getCustomizationState(),
          slot.slotIndex,
          nameInput.value,
        );
        this.callbacks.onPresetsUpdated(updated);
      });

      const status = document.createElement('span');
      status.className = 'dm-preset-status';
      status.textContent = isActive
        ? 'Active'
        : slot.layout
          ? 'Saved'
          : 'Empty';

      top.append(slotTag, nameInput, status);

      const buttons = document.createElement('div');
      buttons.className = 'dm-preset-buttons';

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'dm-btn dm-btn-save dm-btn-xs';
      applyBtn.dataset.testid = `dm-preset-apply-${slot.slotIndex}`;
      applyBtn.disabled = !slot.layout;
      applyBtn.textContent = 'Apply Layout';
      applyBtn.addEventListener('click', () => {
        if (!this.draft) return;
        uiSound.playTap();
        const res = applyPresetSlotToDraft(
          this.callbacks.getCustomizationState(),
          this.draft,
          slot.slotIndex,
        );
        this.draft = res.draft;
        this.showToast(res.message);
        this.closePresetsModal();
        this.syncLiveSceneAndUi();
      });

      const saveSlotBtn = document.createElement('button');
      saveSlotBtn.type = 'button';
      saveSlotBtn.className = 'dm-btn dm-btn-subtle dm-btn-xs';
      saveSlotBtn.dataset.testid = `dm-preset-save-${slot.slotIndex}`;
      saveSlotBtn.textContent = slot.layout ? 'Overwrite Slot' : 'Save Current';
      saveSlotBtn.addEventListener('click', () => {
        uiSound.playTap();
        if (slot.layout && this.pendingOverwriteSlot !== slot.slotIndex) {
          this.pendingOverwriteSlot = slot.slotIndex;
          this.renderPresetsModal();
          return;
        }
        this.commitPresetSave(slot.slotIndex, nameInput.value);
      });

      buttons.append(applyBtn, saveSlotBtn);
      row.append(top, buttons);

      if (this.pendingOverwriteSlot === slot.slotIndex) {
        const confirmBox = document.createElement('div');
        confirmBox.className = 'dm-overwrite-confirm';
        const msg = document.createElement('span');
        msg.textContent = `Overwrite "${slot.name}" with current layout?`;
        const confirmBtns = document.createElement('div');
        confirmBtns.style.display = 'flex';
        confirmBtns.style.gap = '6px';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'dm-btn dm-btn-subtle dm-btn-xs';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => {
          this.pendingOverwriteSlot = null;
          this.renderPresetsModal();
        });

        const yesBtn = document.createElement('button');
        yesBtn.type = 'button';
        yesBtn.className = 'dm-btn dm-btn-danger dm-btn-xs';
        yesBtn.dataset.testid = `dm-preset-confirm-overwrite-${slot.slotIndex}`;
        yesBtn.textContent = 'Overwrite';
        yesBtn.addEventListener('click', () => {
          this.commitPresetSave(slot.slotIndex, nameInput.value);
        });

        confirmBtns.append(cancelBtn, yesBtn);
        confirmBox.append(msg, confirmBtns);
        row.append(confirmBox);
      }

      this.presetListEl.append(row);
    }
  }

  private commitPresetSave(slotIndex: 0 | 1 | 2, name: string): void {
    if (!this.draft) return;
    const latest = this.callbacks.getCustomizationState();
    const res = saveDraftToPresetSlot(latest, this.draft, slotIndex, name);
    this.draft = res.draft;
    this.pendingOverwriteSlot = null;
    uiSound.playServeComplete(true);
    this.callbacks.onPresetsUpdated(res.customization);
    this.showToast(`Saved layout "${res.customization.presets[slotIndex].name}"!`);
    this.renderPresetsModal();
    this.renderUi();
  }

  private syncLiveSceneAndUi(): void {
    if (!this.draft) return;
    const rendered = resolveRenderedLayout(this.draft);
    this.callbacks.onRenderLiveLayout(rendered);
    if (this.shelfExpanded) {
      this.callbacks.onSelectionChanged(this.selectedTarget, this.activeCategory);
    } else {
      this.callbacks.onSelectionChanged(null, null);
    }
    this.renderUi();
  }

  private renderUi(): void {
    if (!this.draft) return;
    const customization = this.callbacks.getCustomizationState();
    const money = this.callbacks.getMoney();
    const dirty = isDraftDirty(customization, this.draft);

    // Top bar
    this.moneyValueEl.textContent = money.toFixed(2);
    this.saveBtn.classList.toggle('is-dirty', dirty);
    this.saveBtn.textContent = dirty ? 'Save Changes ●' : 'Saved ✓';
    this.toggleShelfBtn.textContent = this.shelfExpanded
      ? 'Hide Shelf'
      : 'Catalogue';

    const targetLabel = this.getTargetLabel(this.selectedTarget);
    const equippedId = getEquippedItemForTarget(
      this.draft.layout,
      this.selectedTarget,
    );
    const equippedName = equippedId
      ? (getCatalogItemById(equippedId)?.displayName ?? 'None')
      : 'Empty Slot';
    this.contextTitleEl.textContent = targetLabel;
    this.contextHintEl.textContent = `· ${equippedName}`;

    // Active preview strip
    if (this.draft.preview) {
      const pItem = getCatalogItemById(this.draft.preview.itemId);
      const isOwned = customization.ownedItemIds.includes(
        this.draft.preview.itemId,
      );
      this.previewTextEl.textContent = `Previewing ${pItem?.displayName ?? 'item'}${isOwned ? ' (Owned — click Equip to apply)' : ' (Unowned — not charged)'}`;
      this.previewStripEl.classList.remove('is-hidden');
    } else {
      this.previewStripEl.classList.add('is-hidden');
    }

    // Collapsible shelf vs slim room-view bar
    this.shelfShellEl.classList.toggle('is-hidden', !this.shelfExpanded);
    this.collapsedBarEl.classList.toggle('is-hidden', this.shelfExpanded);

    if (!this.shelfExpanded) return;

    // Left / Mobile Category Tabs
    this.categoryRailEl.innerHTML = '';
    for (const cat of CUSTOMIZATION_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = `dm-cat-tab${cat.id === this.activeCategory ? ' is-active' : ''}`;
      btn.dataset.testid = `dm-cat-${cat.id}`;
      btn.setAttribute('aria-selected', String(cat.id === this.activeCategory));

      const lbl = document.createElement('span');
      lbl.textContent = cat.shortLabel;
      const cnt = document.createElement('span');
      cnt.className = 'dm-cat-count';
      cnt.textContent = String(getCatalogItemsForCategory(cat.id).length);

      btn.append(lbl, cnt);
      btn.addEventListener('click', () => this.selectCategory(cat.id));
      this.categoryRailEl.append(btn);
    }

    // Shelf Header + Multi-Anchor / Linked-Window Switcher
    const catMeta = CUSTOMIZATION_CATEGORY_BY_ID[this.activeCategory];
    this.shelfHeadingEl.textContent = catMeta.label;
    this.anchorSwitcherEl.innerHTML = '';
    if (!catMeta.isSurface) {
      if (catMeta.id === 'windows') {
        const linkedBtn = document.createElement('button');
        linkedBtn.type = 'button';
        const isLinkedSel = this.selectedTarget.kind === 'window_group';
        linkedBtn.className = `dm-anchor-btn dm-anchor-btn-linked${isLinkedSel ? ' is-active' : ''}`;
        linkedBtn.dataset.testid = 'dm-anchor-window_group';
        linkedBtn.title = 'Apply one window treatment cleanly across all 3 storefront bays';
        linkedBtn.textContent = 'All 3 Windows';
        linkedBtn.addEventListener('click', () => this.selectLinkedWindowsGroup());
        this.anchorSwitcherEl.append(linkedBtn);
      }

      const anchors = getAnchorsForCategory(
        catMeta.id as Exclude<CustomizationCategoryId, 'walls' | 'flooring' | 'counter'>,
      );
      for (const anchor of anchors) {
        const active = isAnchorActiveInLayout(anchor.id, this.draft.layout);
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSel =
          this.selectedTarget.kind === 'anchor' &&
          this.selectedTarget.anchorId === anchor.id;
        btn.className = `dm-anchor-btn${isSel ? ' is-active' : ''}`;
        btn.dataset.testid = `dm-anchor-${anchor.id}`;
        btn.disabled = !active;
        btn.title = active
          ? anchor.label
          : 'Place a compatible table first to unlock this slot';
        btn.textContent = anchor.shortLabel ?? anchor.label;
        btn.addEventListener('click', () => this.selectAnchor(anchor.id));
        this.anchorSwitcherEl.append(btn);
      }
    }

    // Horizontal Item Cards (Reference A)
    const items = getCatalogItemsForCategory(this.activeCategory);
    this.cardsRailEl.innerHTML = '';
    for (const item of items) {
      this.cardsRailEl.append(this.buildItemCard(item, customization, money));
    }
  }

  private buildItemCard(
    item: CustomizationItemDef,
    customization: RestaurantCustomizationState,
    money: number,
  ): HTMLDivElement {
    const draft = this.draft!;
    const status = getItemPresentationStatus(
      item.id,
      this.selectedTarget,
      customization,
      draft,
    );
    const isOwned = customization.ownedItemIds.includes(item.id);
    const canAfford = money + 0.0001 >= item.price;

    const card = document.createElement('div');
    card.className = `dm-card${status === 'equipped' ? ' is-equipped' : ''}${status === 'previewing' ? ' is-previewing' : ''}`;
    card.dataset.testid = `dm-card-${item.id}`;
    card.dataset.status = status;

    const ribbon = document.createElement('span');
    ribbon.className = `dm-card-ribbon dm-ribbon-${status}`;
    ribbon.textContent =
      status === 'previewing'
        ? 'Previewing'
        : status === 'equipped'
          ? 'Equipped'
          : status === 'default'
            ? 'Default'
            : status === 'owned'
              ? 'Owned'
              : formatTaka(item.price);
    card.append(ribbon);

    const artWrap = document.createElement('div');
    artWrap.className = `dm-card-art${item.surfaceType ? ' is-swatch' : ''}`;
    artWrap.title = `${item.displayName} — tap to preview in room`;
    artWrap.addEventListener('click', () => {
      if (status === 'previewing') {
        this.handleRevertPreview();
      } else if (status !== 'equipped') {
        this.handlePreviewItem(item);
      }
    });

    const img = document.createElement('img');
    img.alt = item.displayName;
    img.loading = 'lazy';
    if (item.atlasCell || item.runtimeCropPart) {
      const cachedThumb = this.itemThumbCache.get(item.id);
      if (cachedThumb) {
        img.src = cachedThumb;
      } else {
        void this.assetLoader
          .getItemThumbnailDataUrl(item.id)
          .then((url) => {
            if (!url) return;
            this.itemThumbCache.set(item.id, url);
            if (img.isConnected) img.src = url;
          });
      }
    } else {
      img.src = item.publicUrl;
    }
    artWrap.append(img);

    const titleBar = document.createElement('div');
    titleBar.className = 'dm-card-titlebar';
    titleBar.textContent = item.displayName;
    titleBar.title = item.shortDescription;

    const actions = document.createElement('div');
    actions.className = 'dm-card-actions';

    if (status === 'equipped') {
      const eqBtn = document.createElement('button');
      eqBtn.type = 'button';
      eqBtn.className = 'dm-card-btn dm-card-btn-equipped';
      eqBtn.disabled = true;
      eqBtn.textContent = 'Equipped ✓';
      actions.append(eqBtn);

      if (
        this.selectedTarget.kind === 'anchor' ||
        this.selectedTarget.kind === 'window_group'
      ) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'dm-card-btn dm-card-btn-remove';
        rmBtn.dataset.testid = `dm-remove-${item.id}`;
        rmBtn.textContent = 'Remove';
        rmBtn.addEventListener('click', () => this.handleUnequipTarget());
        actions.append(rmBtn);
      }
    } else if (isOwned) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'dm-card-btn dm-card-btn-preview';
      prevBtn.dataset.testid = `dm-preview-${item.id}`;
      prevBtn.textContent = status === 'previewing' ? 'Revert' : 'Preview';
      prevBtn.addEventListener('click', () => {
        if (status === 'previewing') {
          this.handleRevertPreview();
        } else {
          this.handlePreviewItem(item);
        }
      });

      const equipBtn = document.createElement('button');
      equipBtn.type = 'button';
      equipBtn.className = 'dm-card-btn dm-card-btn-equip';
      equipBtn.dataset.testid = `dm-equip-${item.id}`;
      equipBtn.textContent = 'Equip';
      equipBtn.addEventListener('click', () => this.handleEquipItem(item));

      actions.append(prevBtn, equipBtn);
    } else {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'dm-card-btn dm-card-btn-preview';
      prevBtn.dataset.testid = `dm-preview-${item.id}`;
      prevBtn.textContent = status === 'previewing' ? 'Revert' : 'Preview';
      prevBtn.addEventListener('click', () => {
        if (status === 'previewing') {
          this.handleRevertPreview();
        } else {
          this.handlePreviewItem(item);
        }
      });

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'dm-card-btn dm-card-btn-buy';
      buyBtn.dataset.testid = `dm-buy-${item.id}`;
      buyBtn.disabled = !canAfford;
      if (canAfford) {
        buyBtn.textContent = `Buy ৳${item.price}`;
      } else {
        const shortfall = Math.max(0.01, item.price - money);
        buyBtn.textContent = `Need ৳${shortfall.toFixed(0)}`;
        buyBtn.title = `Need ৳${shortfall.toFixed(2)} more to buy ${item.displayName}`;
      }
      buyBtn.addEventListener('click', () => this.handleBuyAndEquip(item));

      actions.append(prevBtn, buyBtn);
    }

    card.append(artWrap, titleBar, actions);
    return card;
  }

  private getTargetLabel(target: CustomizationTarget): string {
    if (target.kind === 'surface') {
      return SURFACE_REGIONS_BY_TYPE[target.surface].label;
    }
    if (target.kind === 'window_group') {
      return 'All 3 Windows (Linked)';
    }
    return getAnchorById(target.anchorId)?.label ?? 'Selected Spot';
  }

  private async preloadCurrentCategory(): Promise<void> {
    await this.assetLoader.preloadCategory(this.activeCategory);
  }

  private showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    if (this.toastTimer !== undefined) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 2400);
  }

  private blockPointerLeak(el: HTMLElement): void {
    const stop = (e: Event): void => {
      e.stopPropagation();
    };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('mousedown', stop);
    el.addEventListener('touchstart', stop, { passive: true });
    el.addEventListener('click', stop);
  }
}
