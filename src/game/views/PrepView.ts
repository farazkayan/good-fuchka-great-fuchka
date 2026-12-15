import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import {
  ALL_PREP_INGREDIENTS,
  UNLOCKABLE_PREP_INGREDIENTS,
  getIngredientById,
  isTokAdditionTool,
  type PantryCategory,
  type PrepIngredientDefinition,
  type PrepToolId,
} from '../prep/ingredients';
import {
  applyGarnishToSlot,
  applyTokAddition,
  canServePlate,
  clearPlate,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  getFilledShellCount,
  getPlacedShellCount,
  placeServingPlate,
  placeShellInNextEmptySlot,
  placeShellInSlot,
  pourTamarindTok,
  removeShellFromSlot,
  type PlateState,
  type TokAdditionType,
} from '../prep/prepState';
import { FuchkaPlateView } from '../prep/FuchkaPlateView';
import { OrderTicketCard } from '../prep/OrderTicketCard';
import {
  PrepFeedbackToast,
  playGarnishSprinkleEffect,
  playPlateGlideEffect,
  playScoopFillEffect,
  playShellCrackEffect,
  playShellFlightEffect,
  playTokInfusionEffect,
  playTokPourEffect,
} from '../prep/prepEffects';
import {
  ActionThrottleGuard,
  PREP_FEEDBACK_CONFIG,
  computeDragTiltDeg,
  getMotionDuration,
  getSlotNaturalTransform,
  getValidPrepTargets,
} from '../prep/prepFeedbackLogic';
import type { RestaurantState } from '../types';
import type { IngredientExpenseType } from '../day/economy';
import { getActiveShopModifiers } from '../state/restaurantState';
import type { UserSettings } from '../state/userSettings';
import { RestaurantHud } from '../ui/RestaurantHud';
import { uiSound } from '../utils/audio';
import { syncDomGameState } from '../utils/domState';

export interface PrepViewCallbacks {
  onReturnToCounter: () => void;
  onServeOrder: (plate: PlateState) => void;
  onIngredientUsed?: (ingredient: IngredientExpenseType) => void;
  onPauseAction?: () => void;
  onMyPadAction?: () => void;
}

type MatteButtonStyle = 'serve' | 'back';

/**
 * Clean matte TapBlaze-style hand-drawn button (no glossy highlights) for the prep station apron.
 */
class MattePrepButton extends Phaser.GameObjects.Container {
  private readonly btnWidth: number;
  private readonly btnHeight: number;
  private readonly styleVariant: MatteButtonStyle;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly labelText: Phaser.GameObjects.Text;
  private readonly hitZone: Phaser.GameObjects.Zone;
  private readonly onClick: () => void;

  private enabled = true;
  private isHovered = false;
  private isPressed = false;
  private isReadyHighlighted = false;
  private reducedMotion = false;
  private readyPulseTween?: Phaser.Tweens.Tween;

  public constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    styleVariant: MatteButtonStyle,
    onClick: () => void,
  ) {
    super(scene, x, y);
    this.btnWidth = width;
    this.btnHeight = height;
    this.styleVariant = styleVariant;
    this.onClick = onClick;

    this.bg = scene.add.graphics();
    this.labelText = scene.add
      .text(0, -2, label, {
        fontFamily: FONTS.TITLE,
        fontSize: styleVariant === 'serve' ? '22px' : '17px',
        fontStyle: 'bold',
        color: styleVariant === 'serve' ? '#FFFDF7' : COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.hitZone = scene.add
      .zone(0, 0, width, height)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.add([this.bg, this.labelText, this.hitZone]);
    this.setSize(width, height);
    this.setDepth(42);
    this.redraw();
    this.bindEvents();
    scene.add.existing(this);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.syncReadyPulse();
  }

  public setReadyHighlight(ready: boolean): void {
    if (this.isReadyHighlighted === ready) {
      return;
    }
    this.isReadyHighlighted = ready;
    this.redraw();
    this.syncReadyPulse();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.isHovered = false;
      this.isPressed = false;
      this.stopReadyPulse();
      this.setScale(1);
    }
    if (this.hitZone.input) {
      this.hitZone.input.cursor = enabled ? 'pointer' : 'default';
    }
    this.redraw();
    this.syncReadyPulse();
  }

  private bindEvents(): void {
    this.hitZone.on('pointerover', () => {
      if (!this.enabled) return;
      this.isHovered = true;
      this.stopReadyPulse();
      this.redraw();
      this.tweenScale(1.03);
    });

    this.hitZone.on('pointerout', () => {
      this.isHovered = false;
      this.isPressed = false;
      this.redraw();
      this.tweenScale(1, () => this.syncReadyPulse());
    });

    this.hitZone.on('pointerdown', () => {
      if (!this.enabled) return;
      this.isPressed = true;
      this.stopReadyPulse();
      this.redraw();
      this.tweenScale(0.96);
    });

    this.hitZone.on('pointerup', () => {
      if (!this.enabled || !this.isPressed) return;
      this.isPressed = false;
      this.redraw();
      this.tweenScale(this.isHovered ? 1.03 : 1, () => this.syncReadyPulse());
      this.onClick();
    });
  }

  private syncReadyPulse(): void {
    this.stopReadyPulse();
    if (
      this.styleVariant !== 'serve' ||
      !this.enabled ||
      !this.isReadyHighlighted ||
      this.isHovered ||
      this.isPressed ||
      this.reducedMotion
    ) {
      return;
    }
    this.setScale(1);
    this.readyPulseTween = this.scene.tweens.add({
      targets: this,
      scaleX: 1.024,
      scaleY: 1.024,
      duration: 1050,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopReadyPulse(): void {
    if (this.readyPulseTween) {
      this.readyPulseTween.stop();
      this.readyPulseTween = undefined;
    }
  }

  private tweenScale(target: number, onComplete?: () => void): void {
    this.scene.tweens.killTweensOf(this);
    if (this.reducedMotion) {
      this.setScale(target);
      onComplete?.();
      return;
    }
    this.scene.tweens.add({
      targets: this,
      scaleX: target,
      scaleY: target,
      duration: 85,
      ease: 'Back.easeOut',
      onComplete,
    });
  }

  private redraw(): void {
    const w = this.btnWidth;
    const h = this.btnHeight;
    const hw = w / 2;
    const hh = h / 2;
    const radius = this.styleVariant === 'serve' ? 16 : 14;
    const pressY = this.isPressed ? 2.5 : 0;

    let faceFill: number;
    let bevelFill: number;

    if (!this.enabled) {
      faceFill = this.styleVariant === 'serve' ? 0xb8bfa9 : 0xe4d9c9;
      bevelFill = this.styleVariant === 'serve' ? 0x9ea591 : 0xcfc1ae;
    } else if (this.styleVariant === 'serve') {
      faceFill = this.isPressed
        ? 0x6ca04d
        : this.isHovered
          ? 0x8bc067
          : this.isReadyHighlighted
            ? 0x76b452
            : 0x7cb25a;
      bevelFill = 0x5c8c3f;
    } else {
      faceFill = this.isPressed ? 0xefdfc6 : this.isHovered ? 0xfff5e3 : 0xfff9ee;
      bevelFill = 0xe4d1b4;
    }

    this.bg.clear();

    if (!this.isPressed) {
      this.bg.fillStyle(COLORS.PLUM_INK, 0.24);
      this.bg.fillRoundedRect(-hw + 1, -hh + 5, w, h, radius);
    }

    // Matte lower bevel
    this.bg.fillStyle(bevelFill, 1);
    this.bg.fillRoundedRect(-hw, -hh + pressY, w, h, radius);

    // Clean matte face (no glossy sheen)
    this.bg.fillStyle(faceFill, 1);
    this.bg.fillRoundedRect(-hw, -hh + pressY, w, h - 6, radius);

    // Subtle warm marigold inner accent rim when order matches 100%
    if (this.styleVariant === 'serve' && this.enabled && this.isReadyHighlighted) {
      this.bg.lineStyle(2.4, 0xffe494, 0.9);
      this.bg.strokeRoundedRect(
        -hw + 4,
        -hh + 3 + pressY,
        w - 8,
        h - 11,
        radius - 3,
      );
    }

    // Warm plum-brown hand-drawn outline
    this.bg.lineStyle(3.2, COLORS.PLUM_INK, 1);
    this.bg.strokeRoundedRect(-hw, -hh + pressY, w, h, radius);

    this.labelText.setY(-2 + pressY);
    this.labelText.setAlpha(this.enabled ? 1 : 0.72);
  }
}

interface IngredientBinNode {
  readonly def: PrepIngredientDefinition;
  readonly container: Phaser.GameObjects.Container;
  readonly image: Phaser.GameObjects.Image;
  readonly selectRing: Phaser.GameObjects.Graphics;
  baseY: number;
}

interface PantryTabNode {
  readonly id: PantryCategory;
  readonly label: string;
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly text: Phaser.GameObjects.Text;
  readonly neededDot: Phaser.GameObjects.Graphics;
  readonly hitZone: Phaser.GameObjects.Zone;
}

type ActiveDragPayload =
  | { readonly kind: 'ingredient'; readonly toolId: PrepToolId }
  | { readonly kind: 'plate' }
  | { readonly kind: 'shell'; readonly slotIndex: number };

const PLATE_CENTER_X = 640;
const PLATE_CENTER_Y = 440;
const PLATE_STACK_X = 186;
const PLATE_STACK_Y = 390;
const TRASH_BIN_X = 158;
const TRASH_BIN_Y = 550;

/**
 * Interactive close-up Fuchka Preparation Station (world x = 1280..2560).
 * Supports both mouse/touch drag-and-drop AND tap-to-select + tap-to-apply workflows,
 * with live valid-target highlights, tactile press/flight animations, culinary sound cues,
 * live order ticket checkmarks, and reduced-motion accessibility.
 */
export class PrepView {
  private readonly scene: Phaser.Scene;
  private readonly offsetX = GAME_WIDTH;
  private readonly callbacks: PrepViewCallbacks;
  private readonly hud: RestaurantHud;
  private readonly orderTicket: OrderTicketCard;
  private readonly plateView: FuchkaPlateView;
  private readonly serveButton: MattePrepButton;
  private readonly backButton: MattePrepButton;
  private readonly emptyMatPrompt: Phaser.GameObjects.Container;
  private readonly emptyMatPromptText: Phaser.GameObjects.Text;
  private readonly emptyMatHighlight: Phaser.GameObjects.Graphics;
  private readonly feedbackToast: PrepFeedbackToast;
  private readonly ingredientBins = new Map<PrepToolId, IngredientBinNode>();
  private readonly plateStackContainer: Phaser.GameObjects.Container;
  private readonly trashContainer: Phaser.GameObjects.Container;
  private readonly trashImage: Phaser.GameObjects.Image;
  private readonly trashHighlight: Phaser.GameObjects.Graphics;
  private readonly activeToolBadge: Phaser.GameObjects.Container;
  private readonly activeToolBg: Phaser.GameObjects.Graphics;
  private readonly activeToolLabel: Phaser.GameObjects.Text;
  private readonly kitchenTerracottaMat: Phaser.GameObjects.Graphics;
  private readonly kitchenForestMat: Phaser.GameObjects.Graphics;
  private readonly kitchenSlateMat: Phaser.GameObjects.Graphics;
  private readonly kitchenBrassTokHalo: Phaser.GameObjects.Graphics;
  private readonly pantryTrayContainer: Phaser.GameObjects.Container;
  private readonly pantryTabs = new Map<PantryCategory, PantryTabNode>();
  private readonly throttleGuard = new ActionThrottleGuard();

  private restaurantState: RestaurantState;
  private plateState: PlateState = createEmptyPlateState();
  private activeTool: PrepToolId | null = null;
  private activePantryCategory: PantryCategory = 'spices';
  private lastOrderIdForPantry: number | null = null;
  private isViewInteractive = false;
  private reducedMotion = false;
  private tutorialHintsEnabled = true;
  private emptyMatPulseTween?: Phaser.Tweens.Tween;

  // Active drag state
  private activeDrag: ActiveDragPayload | null = null;
  private dragGhost?: Phaser.GameObjects.Image;
  private lastDragPointerX = 0;
  private lastHoverSlot: number | null = null;
  private lastHoverKatori = false;
  private lastOverTrash = false;
  private lastOverEmptyMat = false;

  public constructor(
    scene: Phaser.Scene,
    initialState: RestaurantState,
    callbacks: PrepViewCallbacks,
  ) {
    this.scene = scene;
    this.restaurantState = initialState;
    this.callbacks = callbacks;

    // 1. Hand-drawn sunlit kitchen prep workstation backdrop
    scene.add
      .image(
        this.offsetX + GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        ASSET_KEYS.PREP_COUNTER_BG,
      )
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(0);

    // 2. Consistent top HUD bar matching the main restaurant screen
    this.hud = new RestaurantHud(
      scene,
      initialState,
      this.offsetX,
      () => this.callbacks.onPauseAction?.(),
      () => this.callbacks.onMyPadAction?.(),
    );

    // 3. Feedback toast manager
    this.feedbackToast = new PrepFeedbackToast(scene);

    // 3b. Dynamic Kitchen Decorations (Terracotta/Forest/Slate Craft Mats + Heirloom Brass Tok Halo)
    this.kitchenTerracottaMat = scene.add.graphics().setDepth(14).setVisible(false);
    const matX = this.offsetX + PLATE_CENTER_X - 204;
    const matY = PLATE_CENTER_Y - 134;
    this.kitchenTerracottaMat.fillStyle(COLORS.PLUM_INK, 0.14);
    this.kitchenTerracottaMat.fillRoundedRect(matX + 3, matY + 5, 408, 272, 26);
    this.kitchenTerracottaMat.fillStyle(0xc96548, 0.92);
    this.kitchenTerracottaMat.fillRoundedRect(matX, matY, 408, 272, 26);
    this.kitchenTerracottaMat.lineStyle(3.2, COLORS.PLUM_INK, 0.92);
    this.kitchenTerracottaMat.strokeRoundedRect(matX, matY, 408, 272, 26);
    this.kitchenTerracottaMat.lineStyle(2.2, 0xfdf1dc, 0.82);
    this.kitchenTerracottaMat.strokeRoundedRect(matX + 10, matY + 10, 388, 252, 18);

    this.kitchenForestMat = scene.add.graphics().setDepth(14).setVisible(false);
    this.kitchenForestMat.fillStyle(COLORS.PLUM_INK, 0.14);
    this.kitchenForestMat.fillRoundedRect(matX + 3, matY + 5, 408, 272, 26);
    this.kitchenForestMat.fillStyle(0x1e5c42, 0.92);
    this.kitchenForestMat.fillRoundedRect(matX, matY, 408, 272, 26);
    this.kitchenForestMat.lineStyle(3.2, COLORS.PLUM_INK, 0.92);
    this.kitchenForestMat.strokeRoundedRect(matX, matY, 408, 272, 26);
    this.kitchenForestMat.lineStyle(2.2, 0xe5a638, 0.88);
    this.kitchenForestMat.strokeRoundedRect(matX + 10, matY + 10, 388, 252, 18);

    this.kitchenSlateMat = scene.add.graphics().setDepth(14).setVisible(false);
    this.kitchenSlateMat.fillStyle(COLORS.PLUM_INK, 0.14);
    this.kitchenSlateMat.fillRoundedRect(matX + 3, matY + 5, 408, 272, 26);
    this.kitchenSlateMat.fillStyle(0x4a6072, 0.92);
    this.kitchenSlateMat.fillRoundedRect(matX, matY, 408, 272, 26);
    this.kitchenSlateMat.lineStyle(3.2, COLORS.PLUM_INK, 0.92);
    this.kitchenSlateMat.strokeRoundedRect(matX, matY, 408, 272, 26);
    this.kitchenSlateMat.lineStyle(2.2, 0xdce6e0, 0.86);
    this.kitchenSlateMat.strokeRoundedRect(matX + 10, matY + 10, 388, 252, 18);

    this.kitchenBrassTokHalo = scene.add.graphics().setDepth(21).setVisible(false);
    const tokX = this.offsetX + 1084;
    const tokY = 168;
    this.kitchenBrassTokHalo.fillStyle(0xf5c556, 0.28);
    this.kitchenBrassTokHalo.fillCircle(tokX, tokY - 4, 78);
    this.kitchenBrassTokHalo.lineStyle(4, 0xd69a2c, 0.95);
    this.kitchenBrassTokHalo.strokeCircle(tokX, tokY - 4, 68);
    this.kitchenBrassTokHalo.lineStyle(2, 0xfff0b3, 0.9);
    this.kitchenBrassTokHalo.strokeCircle(tokX, tokY - 4, 62);

    // 4a. Lower-right Specialty Pantry Tray (shown automatically once any specialty ingredient is unlocked)
    this.pantryTrayContainer = this.createSpecialtyPantryTray();

    // 4b. Upper rail of 6 starter containers + lower-right unlockable specialty ingredients
    for (const def of ALL_PREP_INGREDIENTS) {
      const bin = this.createIngredientBin(def);
      this.ingredientBins.set(def.id, bin);
    }

    // 5. Left workspace equipment: Plate Stack + Trash Bin
    this.plateStackContainer = this.createPlateStack();
    const trashParts = this.createTrashBin();
    this.trashContainer = trashParts.container;
    this.trashImage = trashParts.image;
    this.trashHighlight = trashParts.highlight;

    // 6. Center dashed assembly mat prompt (shown until serving plate is placed)
    const emptyMatParts = this.createEmptyMatPrompt();
    this.emptyMatPrompt = emptyMatParts.container;
    this.emptyMatPromptText = emptyMatParts.promptText;
    this.emptyMatHighlight = emptyMatParts.highlight;

    // 7. Interactive banana-leaf plate & 6 radial fuchka slots
    this.plateView = new FuchkaPlateView(scene, {
      x: this.offsetX + PLATE_CENTER_X,
      y: PLATE_CENTER_Y,
      scale: 1,
      depth: 28,
      interactive: true,
      onSlotTap: (slotIndex, wx, wy) => this.handleSlotTap(slotIndex, wx, wy),
      onSlotDragStart: (slotIndex, pointer) =>
        this.startDrag({ kind: 'shell', slotIndex }, pointer),
      onKatoriTap: (wx, wy) => this.handleKatoriTap(wx, wy),
      onPlateTap: (wx, wy) => this.handlePlateBackdropTap(wx, wy),
    });

    // 8. Pinned paper order ticket cleanly perched on the right oak bench
    this.orderTicket = new OrderTicketCard(
      scene,
      this.offsetX + 1066,
      374,
      initialState.activeOrder,
    );

    // 9. Clean matte action buttons on the lower wooden apron
    this.serveButton = new MattePrepButton(
      scene,
      this.offsetX + PLATE_CENTER_X,
      666,
      252,
      52,
      'Serve Order',
      'serve',
      () => this.handleServeClick(),
    );

    this.backButton = new MattePrepButton(
      scene,
      this.offsetX + 124,
      666,
      168,
      46,
      '← Counter',
      'back',
      () => {
        if (!this.isViewInteractive) return;
        if (
          !this.throttleGuard.tryAcquire(
            'back_button',
            PREP_FEEDBACK_CONFIG.ACTION_BUTTON_DEBOUNCE_MS,
          )
        ) {
          return;
        }
        this.cancelActiveDrag();
        this.callbacks.onReturnToCounter();
      },
    );

    // 10. Compact active-tool badge on lower-right apron (touchscreen-friendly clear button)
    const toolBadgeParts = this.createActiveToolBadge();
    this.activeToolBadge = toolBadgeParts.container;
    this.activeToolBg = toolBadgeParts.bg;
    this.activeToolLabel = toolBadgeParts.label;

    this.bindGlobalPointerEvents();
    this.syncPlateUI(false);
    this.syncWithState(initialState);
  }

  public applyUserSettings(settings: UserSettings): void {
    this.reducedMotion = settings.reducedMotion;
    this.tutorialHintsEnabled = settings.tutorialHints;
    this.plateView.setReducedMotion(this.reducedMotion);
    this.orderTicket.setReducedMotion(this.reducedMotion);
    this.feedbackToast.setReducedMotion(this.reducedMotion);
    this.serveButton.setReducedMotion(this.reducedMotion);
    this.backButton.setReducedMotion(this.reducedMotion);
    this.syncEmptyMatPulse();
  }

  public updateHud(deltaMs: number): void {
    this.hud.update(deltaMs);
  }

  public syncPatienceMeter(state: RestaurantState): void {
    this.hud.syncPatienceOnly(state);
  }

  public syncWithState(state: RestaurantState): void {
    this.restaurantState = state;
    this.hud.syncWithState(state);
    this.orderTicket.updateOrder(state.activeOrder);

    // Apply equipped kitchen & tabletop decorations visibly
    const equipped = state.shopProgress.equippedDecorations;
    this.kitchenTerracottaMat.setVisible(
      equipped.kitchen === 'kitchen_terracotta_mat',
    );
    this.kitchenForestMat.setVisible(
      equipped.kitchen === 'kitchen_forest_mat',
    );
    this.kitchenSlateMat.setVisible(
      equipped.kitchen === 'kitchen_slate_mat',
    );
    this.kitchenBrassTokHalo.setVisible(
      equipped.kitchen === 'kitchen_brass_tok_pot',
    );
    this.plateView.setPlateStyle(equipped.tabletop);

    // Show ONLY unlocked ingredients in the kitchen & organize Specialty Pantry Tray cleanly
    this.syncSpecialtyPantry(state);

    this.isViewInteractive =
      state.dayPhase === 'open' &&
      !state.isPaused &&
      !state.isTransitioning &&
      state.activeView === 'prep' &&
      !state.customerPatience.abandoned;
    if (!this.isViewInteractive) {
      this.cancelActiveDrag();
    }

    const ticketStatus = this.orderTicket.syncPlateProgress(this.plateState, false);
    this.backButton.setEnabled(this.isViewInteractive);
    this.serveButton.setEnabled(
      this.isViewInteractive &&
        state.orderStatus === 'accepted' &&
        canServePlate(this.plateState),
    );
    this.serveButton.setReadyHighlight(ticketStatus.allRequirementsMet);
    this.refreshActiveToolBadge();
  }

  public getPlateState(): PlateState {
    return this.plateState;
  }

  public restorePlateState(plate: PlateState): void {
    this.cancelActiveDrag();
    this.activeTool = null;
    this.plateState = plate;
    this.updateSelectedBinHighlights();
    this.syncPlateUI(false);
  }

  public resetPlate(): void {
    this.cancelActiveDrag();
    this.activeTool = null;
    this.plateState = createEmptyPlateState();
    this.throttleGuard.reset();
    this.updateSelectedBinHighlights();
    this.syncPlateUI(false);
  }

  private createSpecialtyPantryTray(): Phaser.GameObjects.Container {
    const trayX = this.offsetX + 846;
    const trayY = 502;
    const trayW = 414;
    const trayH = 132;
    const container = this.scene.add.container(0, 0).setDepth(21).setVisible(false);

    const frame = this.scene.add.graphics();
    frame.fillStyle(COLORS.PLUM_INK, 0.14);
    frame.fillRoundedRect(trayX + 2, trayY + 4, trayW, trayH, 16);
    frame.fillStyle(0xf9eedd, 0.94);
    frame.fillRoundedRect(trayX, trayY, trayW, trayH, 16);
    frame.fillStyle(0xefdec8, 0.95);
    frame.fillRoundedRect(trayX + 2, trayY + 2, trayW - 4, 34, {
      tl: 14,
      tr: 14,
      bl: 0,
      br: 0,
    });
    frame.lineStyle(2.4, COLORS.PLUM_INK, 0.88);
    frame.strokeRoundedRect(trayX, trayY, trayW, trayH, 16);
    frame.lineStyle(1.6, COLORS.PLUM_INK, 0.35);
    frame.lineBetween(trayX + 8, trayY + 36, trayX + trayW - 8, trayY + 36);
    container.add(frame);

    const tabDefs: readonly { readonly id: PantryCategory; readonly label: string }[] = [
      { id: 'spices', label: 'Spices & Oil' },
      { id: 'toppings', label: 'Toppings' },
      { id: 'tok', label: 'Tok Bar' },
    ];
    const tabW = 124;
    const tabH = 24;
    const gap = 10;
    const totalW = tabDefs.length * tabW + (tabDefs.length - 1) * gap;
    const startX = trayX + Math.round((trayW - totalW) / 2) + tabW / 2;
    const tabY = trayY + 19;

    tabDefs.forEach((t, idx) => {
      const cx = startX + idx * (tabW + gap);
      const bg = this.scene.add.graphics();
      const text = this.scene.add
        .text(0, 0, t.label, {
          fontFamily: FONTS.TITLE,
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const neededDot = this.scene.add.graphics().setVisible(false);
      neededDot.fillStyle(0xe88b26, 1);
      neededDot.fillCircle(tabW / 2 - 10, -5, 4.5);
      neededDot.lineStyle(1.4, COLORS.PLUM_INK, 0.9);
      neededDot.strokeCircle(tabW / 2 - 10, -5, 4.5);

      const hitZone = this.scene.add
        .zone(0, 0, tabW, tabH + 4)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      const tabContainer = this.scene.add.container(cx, tabY, [
        bg,
        text,
        neededDot,
        hitZone,
      ]);

      hitZone.on('pointerup', () => {
        if (!this.isViewInteractive) return;
        const unlockedSet = new Set<string>(
          this.restaurantState.shopProgress.unlockedIngredients,
        );
        const hasAny = UNLOCKABLE_PREP_INGREDIENTS.some(
          (d) => d.pantryCategory === t.id && unlockedSet.has(d.id),
        );
        if (!hasAny) {
          uiSound.playInvalidAction();
          this.showHint(
            `Unlock ${t.label.toLowerCase()} ingredients in the After-Hours Shop!`,
            'info',
          );
          return;
        }
        if (this.activePantryCategory !== t.id) {
          uiSound.playTap();
          this.activePantryCategory = t.id;
          this.syncSpecialtyPantry(this.restaurantState);
        }
      });

      container.add(tabContainer);
      this.pantryTabs.set(t.id, {
        id: t.id,
        label: t.label,
        container: tabContainer,
        bg,
        text,
        neededDot,
        hitZone,
      });
    });

    return container;
  }

  private getOrderNeededPantryCategories(
    state: RestaurantState,
  ): ReadonlySet<PantryCategory> {
    const spec = state.activeOrder.spec;
    const needed = new Set<PantryCategory>();
    if (spec.includeBhajaMasala || spec.includeBlackSalt || spec.includeMustardOil) {
      needed.add('spices');
    }
    if (spec.includeEgg || spec.includeNagaChili) {
      needed.add('toppings');
    }
    if (spec.includeLime || spec.includeMint || spec.includeKhejurGur) {
      needed.add('tok');
    }
    return needed;
  }

  private syncSpecialtyPantry(state: RestaurantState): void {
    const unlockedSet = new Set<string>(state.shopProgress.unlockedIngredients);
    const unlockedItems = UNLOCKABLE_PREP_INGREDIENTS.filter((d) =>
      unlockedSet.has(d.id),
    );

    if (unlockedItems.length === 0) {
      this.pantryTrayContainer.setVisible(false);
      for (const def of UNLOCKABLE_PREP_INGREDIENTS) {
        const node = this.ingredientBins.get(def.id);
        if (node) node.container.setVisible(false);
        if (this.activeTool === def.id) {
          this.activeTool = null;
        }
      }
      this.updateSelectedBinHighlights();
      return;
    }

    this.pantryTrayContainer.setVisible(true);
    const neededTabs = this.getOrderNeededPantryCategories(state);

    // When a brand-new order arrives, gently auto-focus the first unlocked tab it calls for
    if (this.lastOrderIdForPantry !== state.activeOrder.id) {
      this.lastOrderIdForPantry = state.activeOrder.id;
      for (const cat of ['toppings', 'tok', 'spices'] as const) {
        if (
          neededTabs.has(cat) &&
          unlockedItems.some((d) => d.pantryCategory === cat)
        ) {
          this.activePantryCategory = cat;
          break;
        }
      }
    }

    // Ensure the active pantry category actually has at least one unlocked item
    const hasInCurrent = unlockedItems.some(
      (d) => d.pantryCategory === this.activePantryCategory,
    );
    if (!hasInCurrent) {
      this.activePantryCategory = unlockedItems[0]?.pantryCategory ?? 'spices';
    }

    // Redraw the 3 pantry tab buttons
    const tabW = 124;
    const tabH = 24;
    for (const [cat, tab] of this.pantryTabs.entries()) {
      const catHasItems = unlockedItems.some((d) => d.pantryCategory === cat);
      const isActive = cat === this.activePantryCategory;
      tab.bg.clear();
      tab.bg.fillStyle(
        isActive ? 0x6f3e3b : catHasItems ? 0xfff8ec : 0xe4d5c4,
        catHasItems ? 1 : 0.72,
      );
      tab.bg.fillRoundedRect(-tabW / 2, -tabH / 2, tabW, tabH, 8);
      tab.bg.lineStyle(1.8, COLORS.PLUM_INK, catHasItems ? 0.92 : 0.42);
      tab.bg.strokeRoundedRect(-tabW / 2, -tabH / 2, tabW, tabH, 8);
      tab.text.setColor(
        isActive ? '#FFFDF7' : catHasItems ? COLORS.PLUM_INK_HEX : '#8D7474',
      );
      tab.neededDot.setVisible(catHasItems && neededTabs.has(cat));
    }

    // Position visible unlocked ingredients for the active pantry tab cleanly inside the tray
    const activeItems = unlockedItems.filter(
      (d) => d.pantryCategory === this.activePantryCategory,
    );
    const slotXs =
      activeItems.length === 1
        ? [1053]
        : activeItems.length === 2
          ? [984, 1122]
          : [918, 1053, 1188];
    const trayItemY = 586;

    for (const def of UNLOCKABLE_PREP_INGREDIENTS) {
      const node = this.ingredientBins.get(def.id);
      if (!node) continue;
      const idx = activeItems.findIndex((item) => item.id === def.id);
      if (idx >= 0) {
        const localX = slotXs[idx] ?? 1053;
        node.baseY = trayItemY;
        node.container.setX(this.offsetX + localX);
        node.container.setY(
          this.activeTool === def.id ? trayItemY - 5 : trayItemY,
        );
        node.container.setVisible(true);
      } else {
        node.container.setVisible(false);
        if (this.activeTool === def.id && !unlockedSet.has(def.id)) {
          this.activeTool = null;
        }
      }
    }

    // Ensure starter bins stay visible
    for (const [id, node] of this.ingredientBins.entries()) {
      if (!node.def.requiresUnlock) {
        node.container.setVisible(true);
      } else if (!unlockedSet.has(id) && this.activeTool === id) {
        this.activeTool = null;
      }
    }

    this.updateSelectedBinHighlights();
  }

  private createIngredientBin(def: PrepIngredientDefinition): IngredientBinNode {
    const worldX = this.offsetX + def.railX;
    const worldY = def.railY;
    const container = this.scene.add.container(worldX, worldY).setDepth(22);

    const isPantryTile = Boolean(def.requiresUnlock);

    // Grounded contact shadow on the cream prep shelf / pantry tray
    const shadow = isPantryTile
      ? this.scene.add.ellipse(1, 22, 76, 18, COLORS.PLUM_INK, 0.14)
      : this.scene.add.ellipse(2, 54, 134, 34, COLORS.PLUM_INK, 0.16);

    // Warm matte active-tool selection frame tailored cleanly to each container silhouette
    const isWideRound = def.id === 'shells' || def.id === 'tamarind_tok';
    const ringW = isPantryTile ? 120 : isWideRound ? 172 : 154;
    const ringH = isPantryTile ? 86 : 146;
    const ringYOffset = isPantryTile ? -2 : 0;
    const selectRing = this.scene.add.graphics();
    selectRing.fillStyle(0xffe7a8, 0.52);
    selectRing.fillRoundedRect(
      -ringW / 2,
      -ringH / 2 + ringYOffset,
      ringW,
      ringH,
      isPantryTile ? 14 : 20,
    );
    selectRing.lineStyle(isPantryTile ? 2.8 : 3.4, COLORS.PLUM_INK, 0.92);
    selectRing.strokeRoundedRect(
      -ringW / 2,
      -ringH / 2 + ringYOffset,
      ringW,
      ringH,
      isPantryTile ? 14 : 20,
    );
    selectRing.setVisible(false);

    const image = this.scene.add
      .image(0, isPantryTile ? -11 : -4, def.binTextureKey)
      .setScale(def.binScale);

    // Crisp compact ingredient label pill tucked cleanly along the lower front lip
    const labelY = isPantryTile ? 31 : 66;
    const labelText = this.scene.add
      .text(0, labelY, def.label, {
        fontFamily: FONTS.UI,
        fontSize: isPantryTile ? '11px' : '12.5px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const pillW = isPantryTile
      ? Math.max(76, labelText.width + 12)
      : Math.max(88, labelText.width + 18);
    const pillH = isPantryTile ? 19 : 22;
    const labelBg = this.scene.add.graphics();
    labelBg.fillStyle(0xfff9ee, 0.96);
    labelBg.fillRoundedRect(-pillW / 2, labelY - pillH / 2, pillW, pillH, 8);
    labelBg.lineStyle(isPantryTile ? 1.7 : 2, COLORS.PLUM_INK, 0.9);
    labelBg.strokeRoundedRect(-pillW / 2, labelY - pillH / 2, pillW, pillH, 8);

    const hitZone = this.scene.add
      .zone(0, isPantryTile ? 0 : 4, isPantryTile ? 122 : 160, isPantryTile ? 88 : 152)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    container.add([shadow, selectRing, image, labelBg, labelText, hitZone]);

    hitZone.on('pointerover', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: def.binScale * 1.055,
        scaleY: def.binScale * 1.055,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: def.binScale,
        scaleY: def.binScale,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isViewInteractive || !container.visible) return;

      // Immediate tactile press acknowledgement (especially helpful on touchscreens)
      this.scene.tweens.killTweensOf(image);
      image.setScale(def.binScale * 0.94);

      const startX = pointer.worldX;
      const startY = pointer.worldY;
      let dragStarted = false;

      const restoreScale = (): void => {
        this.scene.tweens.killTweensOf(image);
        this.scene.tweens.add({
          targets: image,
          scaleX: def.binScale,
          scaleY: def.binScale,
          duration: getMotionDuration(95, this.reducedMotion, 35),
          ease: 'Back.easeOut',
        });
      };

      const cleanupListeners = (): void => {
        this.scene.input.off('pointermove', onMove);
        this.scene.input.off('pointerup', onUp);
        this.scene.input.off('pointerupoutside', onCancel);
        this.scene.input.off('gameout', onCancel);
      };

      const onMove = (movePtr: Phaser.Input.Pointer): void => {
        if (dragStarted) return;
        if (
          Math.hypot(movePtr.worldX - startX, movePtr.worldY - startY) >=
          PREP_FEEDBACK_CONFIG.DRAG_START_THRESHOLD_PX
        ) {
          dragStarted = true;
          cleanupListeners();
          restoreScale();
          this.selectTool(def.id, true);
          this.startDrag({ kind: 'ingredient', toolId: def.id }, movePtr);
        }
      };

      const onUp = (): void => {
        cleanupListeners();
        restoreScale();
        if (!dragStarted) {
          this.toggleToolSelection(def.id);
        }
      };

      const onCancel = (): void => {
        cleanupListeners();
        restoreScale();
      };

      this.scene.input.on('pointermove', onMove);
      this.scene.input.on('pointerup', onUp);
      this.scene.input.on('pointerupoutside', onCancel);
      this.scene.input.on('gameout', onCancel);
    });

    return {
      def,
      container,
      image,
      selectRing,
      baseY: worldY,
    };
  }

  private createPlateStack(): Phaser.GameObjects.Container {
    const worldX = this.offsetX + PLATE_STACK_X;
    const worldY = PLATE_STACK_Y;
    const container = this.scene.add.container(worldX, worldY).setDepth(24);

    const shadow = this.scene.add.ellipse(2, 56, 152, 42, COLORS.PLUM_INK, 0.16);
    const image = this.scene.add
      .image(0, 0, ASSET_KEYS.PREP_PLATE_STACK)
      .setScale(0.74);

    const label = this.createEquipmentTag('Plates', 0, 72);

    const hitZone = this.scene.add
      .zone(0, 4, 178, 162)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    container.add([shadow, image, label, hitZone]);

    hitZone.on('pointerover', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.78,
        scaleY: 0.78,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.74,
        scaleY: 0.74,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isViewInteractive) return;

      this.scene.tweens.killTweensOf(image);
      image.setScale(0.7);

      const startX = pointer.worldX;
      const startY = pointer.worldY;
      let dragStarted = false;

      const restoreScale = (): void => {
        this.scene.tweens.killTweensOf(image);
        this.scene.tweens.add({
          targets: image,
          scaleX: 0.74,
          scaleY: 0.74,
          duration: getMotionDuration(95, this.reducedMotion, 35),
          ease: 'Back.easeOut',
        });
      };

      const cleanupListeners = (): void => {
        this.scene.input.off('pointermove', onMove);
        this.scene.input.off('pointerup', onUp);
        this.scene.input.off('pointerupoutside', onCancel);
        this.scene.input.off('gameout', onCancel);
      };

      const onMove = (movePtr: Phaser.Input.Pointer): void => {
        if (dragStarted) return;
        if (
          Math.hypot(movePtr.worldX - startX, movePtr.worldY - startY) >=
          PREP_FEEDBACK_CONFIG.DRAG_START_THRESHOLD_PX
        ) {
          dragStarted = true;
          cleanupListeners();
          restoreScale();
          uiSound.playPlatePickup();
          this.startDrag({ kind: 'plate' }, movePtr);
        }
      };

      const onUp = (): void => {
        cleanupListeners();
        restoreScale();
        if (!dragStarted) {
          this.handlePlacePlate(true);
        }
      };

      const onCancel = (): void => {
        cleanupListeners();
        restoreScale();
      };

      this.scene.input.on('pointermove', onMove);
      this.scene.input.on('pointerup', onUp);
      this.scene.input.on('pointerupoutside', onCancel);
      this.scene.input.on('gameout', onCancel);
    });

    return container;
  }

  private createTrashBin(): {
    container: Phaser.GameObjects.Container;
    image: Phaser.GameObjects.Image;
    highlight: Phaser.GameObjects.Graphics;
  } {
    const worldX = this.offsetX + TRASH_BIN_X;
    const worldY = TRASH_BIN_Y;
    const container = this.scene.add.container(worldX, worldY).setDepth(24);

    const shadow = this.scene.add.ellipse(2, 54, 108, 32, COLORS.PLUM_INK, 0.18);

    const highlight = this.scene.add.graphics();
    highlight.fillStyle(0xf2a596, 0.36);
    highlight.fillCircle(0, 0, 72);
    highlight.lineStyle(3, 0xc73e3a, 0.88);
    highlight.strokeCircle(0, 0, 72);
    highlight.setVisible(false);

    const image = this.scene.add
      .image(0, 0, ASSET_KEYS.PREP_TRASH_BIN)
      .setScale(0.66);

    const label = this.createEquipmentTag('Trash', 0, 64);

    const hitZone = this.scene.add
      .zone(0, 4, 134, 138)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    container.add([shadow, highlight, image, label, hitZone]);

    hitZone.on('pointerover', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.7,
        scaleY: 0.7,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.66,
        scaleY: 0.66,
        angle: 0,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      if (
        !this.throttleGuard.tryAcquire(
          'trash_clear',
          PREP_FEEDBACK_CONFIG.ACTION_BUTTON_DEBOUNCE_MS,
        )
      ) {
        return;
      }
      this.handleClearPlate();
    });

    return { container, image, highlight };
  }

  private createActiveToolBadge(): {
    container: Phaser.GameObjects.Container;
    bg: Phaser.GameObjects.Graphics;
    label: Phaser.GameObjects.Text;
  } {
    const worldX = this.offsetX + 1066;
    const worldY = 670;

    const bg = this.scene.add.graphics();
    const label = this.scene.add
      .text(0, 0, '', {
        fontFamily: FONTS.UI,
        fontSize: '13.5px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const hitZone = this.scene.add
      .zone(0, 0, 224, 42)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    const container = this.scene.add
      .container(worldX, worldY, [bg, label, hitZone])
      .setDepth(42)
      .setVisible(false);

    hitZone.on('pointerdown', () => {
      if (!this.isViewInteractive || this.activeTool === null) return;
      this.selectTool(null, true);
    });

    return { container, bg, label };
  }

  private refreshActiveToolBadge(): void {
    if (!this.activeTool) {
      this.activeToolBadge.setVisible(false);
      return;
    }

    const def = getIngredientById(this.activeTool);
    this.activeToolLabel.setText(`${def.label}  ✕`);
    const w = Math.max(150, Math.min(228, this.activeToolLabel.width + 28));
    const h = 36;

    this.activeToolBg.clear();
    this.activeToolBg.fillStyle(COLORS.PLUM_INK, 0.2);
    this.activeToolBg.fillRoundedRect(-w / 2 + 1, -h / 2 + 3, w, h, 12);
    this.activeToolBg.fillStyle(0xffecc0, 0.98);
    this.activeToolBg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    this.activeToolBg.lineStyle(2.4, COLORS.PLUM_INK, 0.95);
    this.activeToolBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);

    this.activeToolBadge.setVisible(true);
  }

  private createEquipmentTag(
    text: string,
    x: number,
    y: number,
  ): Phaser.GameObjects.Container {
    const labelText = this.scene.add
      .text(0, 0, text, {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const pillW = Math.max(70, labelText.width + 18);
    const pillH = 22;
    const bg = this.scene.add.graphics();
    bg.fillStyle(0xfff9ee, 0.94);
    bg.fillRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9);
    bg.lineStyle(2, COLORS.PLUM_INK, 0.9);
    bg.strokeRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9);

    return this.scene.add.container(x, y, [bg, labelText]);
  }

  private createEmptyMatPrompt(): {
    container: Phaser.GameObjects.Container;
    promptText: Phaser.GameObjects.Text;
    highlight: Phaser.GameObjects.Graphics;
  } {
    const worldX = this.offsetX + PLATE_CENTER_X;
    const worldY = PLATE_CENTER_Y;
    const container = this.scene.add.container(worldX, worldY).setDepth(20);

    const highlight = this.scene.add.graphics();
    highlight.fillStyle(0xffe7a8, 0.22);
    highlight.fillRoundedRect(-178, -110, 356, 220, 24);
    highlight.lineStyle(3, 0x5c943e, 0.85);
    highlight.strokeRoundedRect(-178, -110, 356, 220, 24);
    highlight.setVisible(false);

    const promptText = this.scene.add
      .text(0, 0, 'Tap or drag a serving plate here', {
        fontFamily: FONTS.TITLE,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#6E452F',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const hitZone = this.scene.add
      .zone(0, 0, 356, 224)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerdown', () => {
      if (!this.isViewInteractive || this.activeDrag || this.plateState.hasPlate) {
        return;
      }
      if (
        !this.throttleGuard.tryAcquire(
          'place_plate',
          PREP_FEEDBACK_CONFIG.ACTION_BUTTON_DEBOUNCE_MS,
        )
      ) {
        return;
      }
      this.handlePlacePlate(true);
    });

    container.add([highlight, promptText, hitZone]);
    return { container, promptText, highlight };
  }

  private syncEmptyMatPulse(): void {
    if (this.emptyMatPulseTween) {
      this.emptyMatPulseTween.stop();
      this.emptyMatPulseTween = undefined;
    }
    this.emptyMatPromptText.setAlpha(0.82);
    if (this.reducedMotion || this.plateState.hasPlate) {
      return;
    }
    this.emptyMatPulseTween = this.scene.tweens.add({
      targets: this.emptyMatPromptText,
      alpha: { from: 0.86, to: 0.52 },
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private bindGlobalPointerEvents(): void {
    const onMove = (pointer: Phaser.Input.Pointer): void => {
      if (!this.activeDrag || !this.dragGhost) return;

      const deltaX = pointer.worldX - this.lastDragPointerX;
      this.lastDragPointerX = pointer.worldX;
      this.dragGhost.setPosition(pointer.worldX, pointer.worldY);
      this.dragGhost.setAngle(computeDragTiltDeg(deltaX, this.reducedMotion));

      if (this.activeDrag.kind === 'plate') {
        const overMat =
          !this.plateState.hasPlate &&
          Math.hypot(
            pointer.worldX - (this.offsetX + PLATE_CENTER_X),
            pointer.worldY - PLATE_CENTER_Y,
          ) <= 230;
        if (overMat !== this.lastOverEmptyMat) {
          this.lastOverEmptyMat = overMat;
          this.emptyMatHighlight.setVisible(overMat);
        }
        return;
      }

      if (this.activeDrag.kind === 'shell') {
        const overTrash = this.isOverTrashBin(pointer.worldX, pointer.worldY);
        if (overTrash !== this.lastOverTrash) {
          this.lastOverTrash = overTrash;
          this.trashHighlight.setVisible(overTrash);
          this.scene.tweens.killTweensOf(this.trashImage);
          this.scene.tweens.add({
            targets: this.trashImage,
            scaleX: overTrash ? 0.74 : 0.66,
            scaleY: overTrash ? 0.74 : 0.66,
            angle: overTrash && !this.reducedMotion ? -6 : 0,
            duration: getMotionDuration(95, this.reducedMotion, 35),
            ease: 'Back.easeOut',
          });
        }
        return;
      }

      // Ingredient drag: live target hover highlighting
      this.updateDragTargetHover(
        this.activeDrag.toolId,
        pointer.worldX,
        pointer.worldY,
      );
    };

    const onUp = (pointer: Phaser.Input.Pointer): void => {
      if (!this.activeDrag) return;
      const payload = this.activeDrag;
      this.cancelActiveDrag();
      this.handleDragDrop(payload, pointer.worldX, pointer.worldY);
    };

    const onCancel = (): void => {
      if (!this.activeDrag) return;
      this.cancelActiveDrag();
    };

    this.scene.input.on('pointermove', onMove);
    this.scene.input.on('pointerup', onUp);
    this.scene.input.on('pointerupoutside', onCancel);
    this.scene.input.on('gameout', onCancel);

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.input.off('pointermove', onMove);
      this.scene.input.off('pointerup', onUp);
      this.scene.input.off('pointerupoutside', onCancel);
      this.scene.input.off('gameout', onCancel);
      this.cancelActiveDrag();
      this.feedbackToast.clear();
      if (this.emptyMatPulseTween) {
        this.emptyMatPulseTween.stop();
        this.emptyMatPulseTween = undefined;
      }
    });
  }

  private updateDragTargetHover(
    toolId: PrepToolId,
    worldX: number,
    worldY: number,
  ): void {
    if (!this.plateState.hasPlate) return;

    let hoveredSlot: number | null = null;
    let hoveringKatori = false;

    if (toolId === 'tamarind_tok' || isTokAdditionTool(toolId)) {
      hoveringKatori =
        this.plateView.isOverKatori(worldX, worldY) ||
        this.plateView.isOverPlate(worldX, worldY);
    } else {
      const snapRadius = getActiveShopModifiers(this.restaurantState).prepSnapRadiusPx;
      hoveredSlot = this.plateView.findNearestSlot(worldX, worldY, snapRadius);
    }

    if (
      hoveredSlot !== this.lastHoverSlot ||
      hoveringKatori !== this.lastHoverKatori
    ) {
      this.lastHoverSlot = hoveredSlot;
      this.lastHoverKatori = hoveringKatori;
      this.plateView.setValidTargets(
        getValidPrepTargets(this.plateState, toolId),
        hoveredSlot,
        hoveringKatori,
      );
    }
  }

  private startDrag(
    payload: ActiveDragPayload,
    pointer: Phaser.Input.Pointer,
  ): void {
    this.cancelActiveDrag();
    this.activeDrag = payload;
    this.lastDragPointerX = pointer.worldX;
    this.lastHoverSlot = null;
    this.lastHoverKatori = false;
    this.lastOverTrash = false;
    this.lastOverEmptyMat = false;

    let textureKey: string;
    let scale: number;
    if (payload.kind === 'plate') {
      textureKey = ASSET_KEYS.PREP_PLATE_BASE;
      scale = 0.62;
    } else if (payload.kind === 'shell') {
      const slot = this.plateState.slots[payload.slotIndex];
      textureKey =
        slot?.stage === 'filled'
          ? ASSET_KEYS.PREP_SHELL_FILLED
          : slot?.stage === 'cracked'
            ? ASSET_KEYS.PREP_SHELL_CRACKED
            : ASSET_KEYS.PREP_SHELL_WHOLE;
      scale = 0.56;
    } else {
      const def = getIngredientById(payload.toolId);
      textureKey = def.dragTextureKey;
      scale = def.dragScale;
    }

    this.dragGhost = this.scene.add
      .image(pointer.worldX, pointer.worldY, textureKey)
      .setScale(this.reducedMotion ? scale : scale * 0.85)
      .setAlpha(0.94)
      .setDepth(90);

    if (!this.reducedMotion) {
      this.scene.tweens.add({
        targets: this.dragGhost,
        scaleX: scale,
        scaleY: scale,
        duration: 95,
        ease: 'Back.easeOut',
      });
    }

    if (payload.kind === 'ingredient') {
      this.plateView.setShowEmptyGuides(payload.toolId === 'shells');
      this.plateView.setValidTargets(
        getValidPrepTargets(this.plateState, payload.toolId),
      );
    } else if (payload.kind === 'shell') {
      const overTrash = this.isOverTrashBin(pointer.worldX, pointer.worldY);
      this.lastOverTrash = overTrash;
      this.trashHighlight.setVisible(overTrash);
    } else if (payload.kind === 'plate' && !this.plateState.hasPlate) {
      this.emptyMatHighlight.setVisible(true);
      this.lastOverEmptyMat = true;
    }
  }

  private cancelActiveDrag(): void {
    this.activeDrag = null;
    this.lastHoverSlot = null;
    this.lastHoverKatori = false;
    this.lastOverTrash = false;
    this.lastOverEmptyMat = false;

    if (this.dragGhost) {
      this.scene.tweens.killTweensOf(this.dragGhost);
      this.dragGhost.destroy();
      this.dragGhost = undefined;
    }
    this.trashHighlight.setVisible(false);
    this.emptyMatHighlight.setVisible(false);
    this.scene.tweens.killTweensOf(this.trashImage);
    this.trashImage.setScale(0.66).setAngle(0);

    this.refreshPlateTargetHighlights();
  }

  private handleDragDrop(
    payload: ActiveDragPayload,
    worldX: number,
    worldY: number,
  ): void {
    if (!this.isViewInteractive) return;

    if (payload.kind === 'plate') {
      const distToMat = Math.hypot(
        worldX - (this.offsetX + PLATE_CENTER_X),
        worldY - PLATE_CENTER_Y,
      );
      if (distToMat <= 230) {
        this.handlePlacePlate(false);
      }
      return;
    }

    if (payload.kind === 'shell') {
      if (this.isOverTrashBin(worldX, worldY)) {
        const result = removeShellFromSlot(this.plateState, payload.slotIndex);
        if (result.changed) {
          this.plateState = result.state;
          uiSound.playTrashClear();
          this.bounceTrashBin();
          this.syncPlateUI(true);
        }
      }
      return;
    }

    // Ingredient drop
    this.applyIngredientAtPosition(payload.toolId, worldX, worldY, false);
  }

  private toggleToolSelection(toolId: PrepToolId): void {
    if (this.activeTool === toolId) {
      this.selectTool(null, true);
    } else {
      this.selectTool(toolId, true);
    }
  }

  private selectTool(toolId: PrepToolId | null, playAudio: boolean): void {
    const changed = this.activeTool !== toolId;
    this.activeTool = toolId;
    if (playAudio && changed) {
      if (toolId) {
        uiSound.playToolSelect(toolId);
      } else {
        uiSound.playToolDeselect();
      }
    }
    this.updateSelectedBinHighlights();
    this.refreshPlateTargetHighlights();
    this.refreshActiveToolBadge();
  }

  private updateSelectedBinHighlights(): void {
    for (const [id, node] of this.ingredientBins.entries()) {
      const isSelected = this.activeTool === id;
      node.selectRing.setVisible(isSelected);
      this.scene.tweens.killTweensOf(node.container);
      const targetY = isSelected ? node.baseY - 6 : node.baseY;
      if (this.reducedMotion) {
        node.container.setY(targetY);
      } else {
        this.scene.tweens.add({
          targets: node.container,
          y: targetY,
          duration: 110,
          ease: 'Cubic.easeOut',
        });
      }
    }
  }

  private refreshPlateTargetHighlights(): void {
    this.plateView.setShowEmptyGuides(
      this.plateState.hasPlate && this.activeTool === 'shells',
    );
    this.plateView.setValidTargets(
      getValidPrepTargets(this.plateState, this.activeTool),
    );
  }

  private handlePlacePlate(animateGlideFromStack: boolean): void {
    const result = placeServingPlate(this.plateState);
    if (!result.changed) {
      uiSound.playInvalidAction();
      this.showHint('A serving plate is already on the mat!', 'warning');
      return;
    }
    this.plateState = result.state;
    uiSound.playPlatePlace();

    if (animateGlideFromStack) {
      playPlateGlideEffect(
        this.scene,
        this.offsetX + PLATE_STACK_X,
        PLATE_STACK_Y,
        this.offsetX + PLATE_CENTER_X,
        PLATE_CENTER_Y,
        { reducedMotion: this.reducedMotion },
      );
    }

    this.syncPlateUI(true);

    // Subtle lift pop on plate stack
    if (!this.reducedMotion) {
      this.scene.tweens.killTweensOf(this.plateStackContainer);
      this.plateStackContainer.setScale(1);
      this.scene.tweens.add({
        targets: this.plateStackContainer,
        scaleX: 0.94,
        scaleY: 0.94,
        duration: 85,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
    }
  }

  private handleClearPlate(): void {
    if (!this.plateState.hasPlate) {
      uiSound.playInvalidAction();
      this.showHint('Nothing on the mat to discard.', 'info');
      return;
    }
    const result = clearPlate(this.plateState);
    if (result.changed) {
      this.plateState = result.state;
      uiSound.playTrashClear();
      this.bounceTrashBin();
      this.syncPlateUI(false);
      if (result.feedback) {
        this.showHint(result.feedback, 'info');
      }
    }
  }

  private handleSlotTap(
    slotIndex: number,
    worldX: number,
    worldY: number,
  ): void {
    if (!this.isViewInteractive || !this.plateState.hasPlate) return;

    if (
      !this.throttleGuard.tryAcquire(
        `slot:${slotIndex}`,
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const slot = this.plateState.slots[slotIndex];
    if (!slot) return;

    // 1. Placing a shell into an empty slot
    if (slot.stage === 'empty') {
      if (this.activeTool === 'shells') {
        this.applyShellPlacement(slotIndex, true);
      } else {
        uiSound.playInvalidAction();
        this.plateView.playSlotInvalidNudge(slotIndex);
        if (this.tutorialHintsEnabled) {
          this.showHint(
            'Select or drag Fuchka Shells to place a crispy shell here.',
            'info',
          );
        }
      }
      return;
    }

    // 2. Cracking a whole shell open (works with bare hands OR shells tool)
    if (
      slot.stage === 'whole' &&
      (this.activeTool === null || this.activeTool === 'shells')
    ) {
      const result = crackShellInSlot(this.plateState, slotIndex);
      if (result.changed) {
        this.plateState = result.state;
        uiSound.playShellCrack();
        playShellCrackEffect(this.scene, worldX, worldY, {
          reducedMotion: this.reducedMotion,
        });
        this.syncPlateUI(true);
      }
      return;
    }

    // 3. Apply the currently selected ingredient tool to this slot
    if (this.activeTool === null) {
      uiSound.playInvalidAction();
      this.plateView.playSlotInvalidNudge(slotIndex);
      if (this.tutorialHintsEnabled) {
        if (slot.stage === 'cracked') {
          this.showHint(
            'Select Aloo & Chola to scoop filling into this cracked shell.',
            'info',
          );
        } else {
          this.showHint(
            'Select garnishes to top this shell, or drag it to the Trash bin.',
            'info',
          );
        }
      }
      return;
    }

    this.applyToolToSlot(this.activeTool, slotIndex, worldX, worldY);
  }

  private handleKatoriTap(worldX: number, worldY: number): void {
    if (!this.isViewInteractive || !this.plateState.hasPlate) return;

    if (
      !this.throttleGuard.tryAcquire(
        'katori',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    if (this.activeTool === 'tamarind_tok') {
      this.applyTokPour(worldX, worldY);
      return;
    }

    if (isTokAdditionTool(this.activeTool)) {
      this.applyTokInfusion(this.activeTool, worldX, worldY);
      return;
    }

    uiSound.playInvalidAction();
    this.plateView.playKatoriInvalidNudge();
    if (!this.tutorialHintsEnabled) return;

    if (this.plateState.tokLevel === 0) {
      this.showHint(
        'Select or drag Tamarind Tok to pour into the center katori.',
        'info',
      );
    } else if (this.plateState.tokLevel === 1) {
      this.showHint(
        'Pour Tamarind Tok again for Extra Tangy (2×), or infuse Lime/Mint/Gur.',
        'info',
      );
    } else {
      this.showHint(
        'Katori is brimming with Extra Tangy tok! Add Lime, Mint, or Gur if ordered.',
        'info',
      );
    }
  }

  private handlePlateBackdropTap(_worldX: number, _worldY: number): void {
    if (!this.isViewInteractive || !this.plateState.hasPlate) return;

    if (
      !this.throttleGuard.tryAcquire(
        'plate_backdrop',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    if (this.activeTool === 'shells') {
      const nextEmpty = this.plateState.slots.find((s) => s.stage === 'empty');
      const result = placeShellInNextEmptySlot(this.plateState);
      if (result.changed) {
        this.plateState = result.state;
        this.callbacks.onIngredientUsed?.('shell');
        uiSound.playShellPlace();
        if (nextEmpty) {
          this.triggerShellFlight(nextEmpty.index);
        }
        this.syncPlateUI(true);
      } else if (result.feedback) {
        uiSound.playInvalidAction();
        this.showHint(result.feedback, 'warning');
      }
    } else if (this.activeTool === 'tamarind_tok') {
      const katoriPos = this.plateView.getKatoriWorldPosition();
      this.applyTokPour(katoriPos.x, katoriPos.y);
    } else if (isTokAdditionTool(this.activeTool)) {
      const katoriPos = this.plateView.getKatoriWorldPosition();
      this.applyTokInfusion(this.activeTool, katoriPos.x, katoriPos.y);
    }
  }

  private applyIngredientAtPosition(
    toolId: PrepToolId,
    worldX: number,
    worldY: number,
    fromTap: boolean,
  ): void {
    if (!this.plateState.hasPlate) {
      if (
        Math.hypot(
          worldX - (this.offsetX + PLATE_CENTER_X),
          worldY - PLATE_CENTER_Y,
        ) <= 220
      ) {
        uiSound.playInvalidAction();
        this.showHint('Place a serving plate onto the mat first!', 'warning');
      }
      return;
    }

    if (toolId === 'tamarind_tok') {
      if (
        this.plateView.isOverKatori(worldX, worldY) ||
        this.plateView.isOverPlate(worldX, worldY)
      ) {
        const katoriPos = this.plateView.getKatoriWorldPosition();
        this.applyTokPour(katoriPos.x, katoriPos.y);
      }
      return;
    }

    if (isTokAdditionTool(toolId)) {
      if (
        this.plateView.isOverKatori(worldX, worldY) ||
        this.plateView.isOverPlate(worldX, worldY)
      ) {
        const katoriPos = this.plateView.getKatoriWorldPosition();
        this.applyTokInfusion(toolId, katoriPos.x, katoriPos.y);
      }
      return;
    }

    const snapRadius = getActiveShopModifiers(this.restaurantState).prepSnapRadiusPx;
    const nearestSlot = this.plateView.findNearestSlot(worldX, worldY, snapRadius);

    if (toolId === 'shells') {
      if (
        nearestSlot !== null &&
        this.plateState.slots[nearestSlot]?.stage === 'empty'
      ) {
        this.applyShellPlacement(nearestSlot, fromTap);
      } else if (this.plateView.isOverPlate(worldX, worldY)) {
        const nextEmpty = this.plateState.slots.find((s) => s.stage === 'empty');
        const result = placeShellInNextEmptySlot(this.plateState);
        if (result.changed) {
          this.plateState = result.state;
          this.callbacks.onIngredientUsed?.('shell');
          uiSound.playShellPlace();
          if (fromTap && nextEmpty) {
            this.triggerShellFlight(nextEmpty.index);
          }
          this.syncPlateUI(true);
        } else if (result.feedback) {
          uiSound.playInvalidAction();
          this.showHint(result.feedback, 'warning');
        }
      }
      return;
    }

    if (nearestSlot !== null) {
      const slotPos = this.plateView.getSlotWorldPosition(nearestSlot);
      this.applyToolToSlot(toolId, nearestSlot, slotPos.x, slotPos.y);
    }
  }

  private triggerShellFlight(slotIndex: number): void {
    const shellsBin = this.ingredientBins.get('shells');
    if (!shellsBin) return;
    const dest = this.plateView.getSlotWorldPosition(slotIndex);
    const natural = getSlotNaturalTransform(slotIndex);
    playShellFlightEffect(
      this.scene,
      shellsBin.container.x,
      shellsBin.container.y + 8,
      dest.x,
      dest.y,
      natural.shellAngleDeg,
      { reducedMotion: this.reducedMotion },
    );
  }

  private applyShellPlacement(slotIndex: number, animateFlight: boolean): void {
    const result = placeShellInSlot(this.plateState, slotIndex);
    if (result.changed) {
      this.plateState = result.state;
      this.callbacks.onIngredientUsed?.('shell');
      uiSound.playShellPlace();
      if (animateFlight) {
        this.triggerShellFlight(slotIndex);
      }
      this.syncPlateUI(true);
    } else if (result.feedback) {
      uiSound.playInvalidAction();
      this.plateView.playSlotInvalidNudge(slotIndex);
      this.showHint(result.feedback, 'warning');
    }
  }

  private applyToolToSlot(
    toolId: PrepToolId,
    slotIndex: number,
    worldX: number,
    worldY: number,
  ): void {
    if (toolId === 'aloo_chola') {
      const result = fillShellInSlot(this.plateState, slotIndex);
      if (result.changed) {
        this.plateState = result.state;
        this.callbacks.onIngredientUsed?.('aloo_chola');
        uiSound.playScoopFill();
        playScoopFillEffect(this.scene, worldX, worldY, {
          reducedMotion: this.reducedMotion,
        });
        this.syncPlateUI(true);
      } else if (result.feedback) {
        uiSound.playInvalidAction();
        this.plateView.playSlotInvalidNudge(slotIndex);
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    if (
      toolId === 'onion' ||
      toolId === 'cilantro' ||
      toolId === 'chili' ||
      toolId === 'bhaja_masala' ||
      toolId === 'black_salt' ||
      toolId === 'boiled_egg' ||
      toolId === 'mustard_oil' ||
      toolId === 'naga_chili'
    ) {
      const result = applyGarnishToSlot(this.plateState, slotIndex, toolId);
      if (result.changed) {
        this.plateState = result.state;
        this.callbacks.onIngredientUsed?.(toolId);
        const updatedSlot = this.plateState.slots[slotIndex];
        const isExtraSpicy =
          toolId === 'chili' && (updatedSlot?.chiliLevel ?? 0) >= 2;
        uiSound.playGarnishSprinkle(toolId, isExtraSpicy);
        playGarnishSprinkleEffect(this.scene, worldX, worldY, toolId, {
          reducedMotion: this.reducedMotion,
        });
        this.syncPlateUI(true);
      } else if (result.feedback) {
        uiSound.playInvalidAction();
        this.plateView.playSlotInvalidNudge(slotIndex);
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    if (toolId === 'tamarind_tok') {
      const katoriPos = this.plateView.getKatoriWorldPosition();
      this.applyTokPour(katoriPos.x, katoriPos.y);
      return;
    }

    if (isTokAdditionTool(toolId)) {
      const katoriPos = this.plateView.getKatoriWorldPosition();
      this.applyTokInfusion(toolId, katoriPos.x, katoriPos.y);
    }
  }

  private applyTokPour(worldX: number, worldY: number): void {
    const result = pourTamarindTok(this.plateState);
    if (result.changed) {
      this.plateState = result.state;
      this.callbacks.onIngredientUsed?.('tok_pour');
      const isExtra = this.plateState.tokLevel === 2;
      uiSound.playTokPour(isExtra);
      playTokPourEffect(this.scene, worldX, worldY, isExtra, {
        reducedMotion: this.reducedMotion,
      });
      this.syncPlateUI(true);
    } else if (result.feedback) {
      uiSound.playInvalidAction();
      this.plateView.playKatoriInvalidNudge();
      this.showHint(result.feedback, 'warning');
    }
  }

  private applyTokInfusion(
    addition: TokAdditionType,
    worldX: number,
    worldY: number,
  ): void {
    const result = applyTokAddition(this.plateState, addition);
    if (result.changed) {
      this.plateState = result.state;
      this.callbacks.onIngredientUsed?.(addition);
      uiSound.playTokInfusion(addition);
      playTokInfusionEffect(this.scene, worldX, worldY, addition, {
        reducedMotion: this.reducedMotion,
      });
      if (result.feedback) {
        this.showHint(result.feedback, 'success');
      }
      this.syncPlateUI(true);
    } else if (result.feedback) {
      uiSound.playInvalidAction();
      this.plateView.playKatoriInvalidNudge();
      this.showHint(result.feedback, 'warning');
    }
  }

  private handleServeClick(): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        'serve_button',
        PREP_FEEDBACK_CONFIG.ACTION_BUTTON_DEBOUNCE_MS,
      )
    ) {
      return;
    }
    if (!canServePlate(this.plateState)) {
      uiSound.playInvalidAction();
      this.showHint(
        'Place a plate and prepare at least one fuchka before serving!',
        'warning',
      );
      return;
    }
    this.cancelActiveDrag();
    this.feedbackToast.clear();
    this.callbacks.onServeOrder(this.plateState);
  }

  private isOverTrashBin(worldX: number, worldY: number): boolean {
    const dx = worldX - (this.offsetX + TRASH_BIN_X);
    const dy = worldY - TRASH_BIN_Y;
    return Math.hypot(dx, dy) <= 84;
  }

  private bounceTrashBin(): void {
    if (this.reducedMotion) return;
    this.scene.tweens.killTweensOf(this.trashContainer);
    this.trashContainer.setScale(1);
    this.scene.tweens.add({
      targets: this.trashContainer,
      scaleX: 1.1,
      scaleY: 0.9,
      duration: 95,
      yoyo: true,
      ease: 'Back.easeOut',
    });
  }

  private showHint(
    message: string,
    tone: 'info' | 'warning' | 'success' = 'info',
  ): void {
    this.feedbackToast.show(this.offsetX + PLATE_CENTER_X, 608, message, tone);
  }

  private syncPlateUI(animate: boolean): void {
    this.emptyMatPrompt.setVisible(!this.plateState.hasPlate);
    this.syncEmptyMatPulse();
    this.plateView.syncState(this.plateState, animate);
    this.refreshPlateTargetHighlights();

    const ticketStatus = this.orderTicket.syncPlateProgress(
      this.plateState,
      animate,
    );
    if (animate && ticketStatus.justBecameReady) {
      uiSound.playOrderReady();
    }

    this.serveButton.setEnabled(
      this.isViewInteractive &&
        this.restaurantState.orderStatus === 'accepted' &&
        canServePlate(this.plateState),
    );
    this.serveButton.setReadyHighlight(ticketStatus.allRequirementsMet);

    syncDomGameState({
      plateHasPlate: this.plateState.hasPlate,
      plateShells: getPlacedShellCount(this.plateState),
      plateFilled: getFilledShellCount(this.plateState),
      plateTok: this.plateState.tokLevel,
    });
  }
}
