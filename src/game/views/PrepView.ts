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
  getIngredientById,
  isDoiPlatterToppingTool,
  isDoiSauceTool,
  isTokAdditionTool,
  type PrepIngredientDefinition,
  type PrepToolId,
} from '../prep/ingredients';
import {
  KITCHEN_ZONE_BOUNDS,
  PREP_TABLE_BOUNDS,
  UPPER_ZONE_SHELF_BOUNDS,
  computePrepGridPlacements,
  getFixedIngredientPlacement,
} from '../prep/prepGridLayout';
import {
  applyGarnishBatch,
  applyGarnishToSlot,
  applyPlatterTopping,
  applySweetDoi,
  applyTamarindChutney,
  applyTokAddition,
  canServePlate,
  clearPlate,
  crackMultipleShells,
  crackShellInSlot,
  createEmptyPlateState,
  dispenseSweetDoi,
  dispenseTamarindChutney,
  dispenseTamarindTok,
  dispenseTamarindTokWithInfusion,
  fillMultipleShells,
  fillShellInSlot,
  getFilledShellCount,
  getPlacedShellCount,
  getPlateDishType,
  placeServingPlate,
  placeShellInNextEmptySlot,
  placeShellInSlot,
  pourTamarindTok,
  removeShellFromSlot,
  stageMultipleShells,
  type GarnishType,
  type PlateState,
  type PlatterToppingType,
  type TokAdditionType,
} from '../prep/prepState';
import type { DishType } from '../prep/recipes';
import { FuchkaPlateView } from '../prep/FuchkaPlateView';
import { KitchenEquipmentStations } from '../prep/KitchenEquipmentStations';
import { OrderTicketCard } from '../prep/OrderTicketCard';
import {
  PrepFeedbackToast,
  playChutneyDrizzleEffect,
  playDoiSpoonEffect,
  playGarnishSprinkleEffect,
  playPlateGlideEffect,
  playPlatterToppingEffect,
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
import {
  prepToolToExpenseType,
  type IngredientExpenseType,
  type IngredientUsageContext,
} from '../day/economy';
import { getGardenCreditsForExpense } from '../garden/gardenManager';
import { getKitchenEquipmentCapabilities } from '../shop/kitchenEquipmentCatalog';
import {
  getActiveKitchenEquipmentLevels,
  getActiveShopModifiers,
} from '../state/restaurantState';
import type { UserSettings } from '../state/userSettings';
import { RestaurantHud } from '../ui/RestaurantHud';
import { uiSound } from '../utils/audio';
import { syncDomGameState } from '../utils/domState';

export interface PrepViewCallbacks {
  onReturnToCounter: () => void;
  onServeOrder: (plate: PlateState) => void;
  onIngredientUsed?: (
    ingredient: IngredientExpenseType,
    usageContext?: IngredientUsageContext,
    actionId?: string,
    quantity?: number,
  ) => void;
  onPauseAction?: () => void;
  onMyPadAction?: () => void;
  onRecipeBookAction?: () => void;
  onGardenAction?: () => void;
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
  readonly baseScale: number;
  readonly selectRing: Phaser.GameObjects.Graphics;
  readonly gardenBadgeContainer: Phaser.GameObjects.Container;
  readonly gardenBadgeBg: Phaser.GameObjects.Graphics;
  readonly gardenBadgeText: Phaser.GameObjects.Text;
  baseY: number;
}

type ActiveDragPayload =
  | { readonly kind: 'ingredient'; readonly toolId: PrepToolId }
  | { readonly kind: 'plate' }
  | { readonly kind: 'shell'; readonly slotIndex: number };

const PLATE_CENTER_X = PREP_TABLE_BOUNDS.matCenterX;
const PLATE_CENTER_Y = PREP_TABLE_BOUNDS.matCenterY;
const PLATE_STACK_X = 132;
const PLATE_STACK_Y = 382;
const TRASH_BIN_X = 132;
const TRASH_BIN_Y = 532;
const TRASH_BASE_SCALE = 0.56;
const ORDER_TICKET_X = 1142;
const ORDER_TICKET_Y = 286;

/**
 * Interactive close-up Fuchka Preparation Station (world x = 1280..2560).
 * Organizes ingredients into four distinct physical kitchen zones along the back of the
 * counter above a spacious, open golden-oak preparation workspace.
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
  private readonly upperSpicesShelf: Phaser.GameObjects.Container;
  private readonly upperSolidsShelf: Phaser.GameObjects.Container;
  private readonly upperTokShelf: Phaser.GameObjects.Container;
  private readonly plateStackContainer: Phaser.GameObjects.Container;
  private readonly plateStackImage: Phaser.GameObjects.Image;
  private readonly plateStackLabelText: Phaser.GameObjects.Text;
  private readonly plateStackLabelBg: Phaser.GameObjects.Graphics;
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
  private readonly equipmentStations: KitchenEquipmentStations;
  private readonly throttleGuard = new ActionThrottleGuard();

  private restaurantState: RestaurantState;
  private plateState: PlateState = createEmptyPlateState();
  private activeDishMode: DishType = 'classic_fuchka';
  private activeTool: PrepToolId | null = null;
  private isViewInteractive = false;
  private reducedMotion = false;
  private tutorialHintsEnabled = true;
  private emptyMatPulseTween?: Phaser.Tweens.Tween;
  private prepActionSeq = 0;

  // Active drag state
  private activeDrag: ActiveDragPayload | null = null;
  private dragGhost?: Phaser.GameObjects.Image;
  private lastDragPointerX = 0;
  private lastHoverSlot: number | null = null;
  private lastHoverKatori = false;
  private lastHoverPlatter = false;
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
      () => this.callbacks.onRecipeBookAction?.(),
      () => this.callbacks.onGardenAction?.(),
    );

    // 3. Feedback toast manager
    this.feedbackToast = new PrepFeedbackToast(scene);

    // 3a. Physical back-of-counter culinary zone architecture (mats, dividers, teak shelves)
    this.drawKitchenPhysicalZones();
    this.upperSpicesShelf = this.createUpperZoneShelf(
      KITCHEN_ZONE_BOUNDS.spices_seasonings.x,
      KITCHEN_ZONE_BOUNDS.spices_seasonings.width,
      KITCHEN_ZONE_BOUNDS.spices_seasonings.label,
      0x6b3e28,
      0x8b563a,
    );
    this.upperSolidsShelf = this.createUpperZoneShelf(
      UPPER_ZONE_SHELF_BOUNDS.solids_upper.x,
      UPPER_ZONE_SHELF_BOUNDS.solids_upper.width,
      UPPER_ZONE_SHELF_BOUNDS.solids_upper.label,
      0x8e5c38,
      0xb58052,
    );
    this.upperTokShelf = this.createUpperZoneShelf(
      UPPER_ZONE_SHELF_BOUNDS.tok_upper.x,
      UPPER_ZONE_SHELF_BOUNDS.tok_upper.width,
      UPPER_ZONE_SHELF_BOUNDS.tok_upper.label,
      0x7c4432,
      0xa86047,
    );

    // 3b. Dynamic Kitchen Decorations (Terracotta/Forest/Slate Craft Mats + Heirloom Brass Tok Trivet)
    const matW = PREP_TABLE_BOUNDS.matW;
    const matH = PREP_TABLE_BOUNDS.matH;
    const matX = this.offsetX + PLATE_CENTER_X - matW / 2;
    const matY = PLATE_CENTER_Y - matH / 2;

    this.kitchenTerracottaMat = scene.add.graphics().setDepth(14).setVisible(false);
    this.kitchenTerracottaMat.fillStyle(COLORS.PLUM_INK, 0.12);
    this.kitchenTerracottaMat.fillRoundedRect(matX + 3, matY + 4, matW, matH, 20);
    this.kitchenTerracottaMat.fillStyle(0xc96548, 0.92);
    this.kitchenTerracottaMat.fillRoundedRect(matX, matY, matW, matH, 20);
    this.kitchenTerracottaMat.lineStyle(3, COLORS.PLUM_INK, 0.92);
    this.kitchenTerracottaMat.strokeRoundedRect(matX, matY, matW, matH, 20);
    this.kitchenTerracottaMat.lineStyle(2, 0xfdf1dc, 0.82);
    this.kitchenTerracottaMat.strokeRoundedRect(matX + 9, matY + 9, matW - 18, matH - 18, 14);

    this.kitchenForestMat = scene.add.graphics().setDepth(14).setVisible(false);
    this.kitchenForestMat.fillStyle(COLORS.PLUM_INK, 0.12);
    this.kitchenForestMat.fillRoundedRect(matX + 3, matY + 4, matW, matH, 20);
    this.kitchenForestMat.fillStyle(0x1e5c42, 0.92);
    this.kitchenForestMat.fillRoundedRect(matX, matY, matW, matH, 20);
    this.kitchenForestMat.lineStyle(3, COLORS.PLUM_INK, 0.92);
    this.kitchenForestMat.strokeRoundedRect(matX, matY, matW, matH, 20);
    this.kitchenForestMat.lineStyle(2, 0xe5a638, 0.88);
    this.kitchenForestMat.strokeRoundedRect(matX + 9, matY + 9, matW - 18, matH - 18, 14);

    this.kitchenSlateMat = scene.add.graphics().setDepth(14).setVisible(false);
    this.kitchenSlateMat.fillStyle(COLORS.PLUM_INK, 0.12);
    this.kitchenSlateMat.fillRoundedRect(matX + 3, matY + 4, matW, matH, 20);
    this.kitchenSlateMat.fillStyle(0x4a6072, 0.92);
    this.kitchenSlateMat.fillRoundedRect(matX, matY, matW, matH, 20);
    this.kitchenSlateMat.lineStyle(3, COLORS.PLUM_INK, 0.92);
    this.kitchenSlateMat.strokeRoundedRect(matX, matY, matW, matH, 20);
    this.kitchenSlateMat.lineStyle(2, 0xdce6e0, 0.86);
    this.kitchenSlateMat.strokeRoundedRect(matX + 9, matY + 9, matW - 18, matH - 18, 14);

    // Ornate hammered-brass trivet halo seated right beneath the prominent Tamarind Tok clay pot
    const tokSlot = getFixedIngredientPlacement('tamarind_tok');
    const tokX = this.offsetX + tokSlot.localX;
    const tokY = tokSlot.localY + 8;
    this.kitchenBrassTokHalo = scene.add.graphics().setDepth(21).setVisible(false);
    this.kitchenBrassTokHalo.fillStyle(0xf5c556, 0.34);
    this.kitchenBrassTokHalo.fillEllipse(tokX, tokY, 152, 66);
    this.kitchenBrassTokHalo.lineStyle(3.2, 0xd69a2c, 0.98);
    this.kitchenBrassTokHalo.strokeEllipse(tokX, tokY, 152, 66);
    this.kitchenBrassTokHalo.lineStyle(1.6, 0xfff0ba, 0.85);
    this.kitchenBrassTokHalo.strokeEllipse(tokX, tokY, 134, 54);

    // 4. Individual physical kitchen containers arranged across the four culinary zones
    for (const def of ALL_PREP_INGREDIENTS) {
      const bin = this.createIngredientBin(def);
      this.ingredientBins.set(def.id, bin);
    }

    // 5. Left workspace utility station: Plate/Platter Stack and Trash Bin
    //    (Upper HUD Recipe Book plaque serves as the single kitchen recipe entry point)
    const plateStackParts = this.createPlateStack();
    this.plateStackContainer = plateStackParts.container;
    this.plateStackImage = plateStackParts.image;
    this.plateStackLabelText = plateStackParts.labelText;
    this.plateStackLabelBg = plateStackParts.labelBg;
    const trashParts = this.createTrashBin();
    this.trashContainer = trashParts.container;
    this.trashImage = trashParts.image;
    this.trashHighlight = trashParts.highlight;

    // 5b. Evolving physical kitchen equipment & controlled automation stations (Task 015)
    this.equipmentStations = new KitchenEquipmentStations(scene, this.offsetX, {
      onStageShells: () => this.handleEquipmentStageShells(),
      onCrackShells: () => this.handleEquipmentCrackShells(),
      onFillShells: () => this.handleEquipmentFillShells(),
      onApplyGarnishBatch: () => this.handleEquipmentGarnishBatch(),
      onDispenseTok: (targetLevel) => this.handleEquipmentDispenseTok(targetLevel),
      onDispenseTokInfusion: () => this.handleEquipmentDispenseTokInfusion(),
      onDispenseDoi: (targetLevel) => this.handleEquipmentDispenseDoi(targetLevel),
      onDispenseChutney: () => this.handleEquipmentDispenseChutney(),
    });

    // 6. Center open-counter assembly prompt (shown until serving plate is placed)
    const emptyMatParts = this.createEmptyMatPrompt();
    this.emptyMatPrompt = emptyMatParts.container;
    this.emptyMatPromptText = emptyMatParts.promptText;
    this.emptyMatHighlight = emptyMatParts.highlight;

    // 7. Generous interactive banana-leaf plate & 6 radial fuchka slots over the golden-oak counter
    this.plateView = new FuchkaPlateView(scene, {
      x: this.offsetX + PLATE_CENTER_X,
      y: PLATE_CENTER_Y,
      scale: 0.92,
      depth: 28,
      interactive: true,
      onSlotTap: (slotIndex, wx, wy) => this.handleSlotTap(slotIndex, wx, wy),
      onSlotDragStart: (slotIndex, pointer) =>
        this.startDrag({ kind: 'shell', slotIndex }, pointer),
      onKatoriTap: (wx, wy) => this.handleKatoriTap(wx, wy),
      onPlateTap: (wx, wy) => this.handlePlateBackdropTap(wx, wy),
    });

    // 8. Collapsible order ticket anchored neatly in the upper-right kitchen area
    this.orderTicket = new OrderTicketCard(
      scene,
      this.offsetX + ORDER_TICKET_X,
      ORDER_TICKET_Y,
      initialState.activeOrder,
      (expanded) => {
        syncDomGameState({ orderTicketExpanded: expanded });
      },
    );

    // 9. Clean matte action buttons on the lower wooden apron
    this.serveButton = new MattePrepButton(
      scene,
      this.offsetX + PLATE_CENTER_X,
      668,
      252,
      50,
      'Serve Order',
      'serve',
      () => this.handleServeClick(),
    );

    this.backButton = new MattePrepButton(
      scene,
      this.offsetX + 104,
      668,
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
    this.syncEquipmentStations();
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

    // Determine active dish mode (respect placed platter if any, otherwise active customer's order)
    this.activeDishMode = this.plateState.hasPlate
      ? getPlateDishType(this.plateState)
      : (state.activeOrder.spec.dish ?? 'classic_fuchka');
    this.syncDishModeVisuals();

    // Lay out ALL unlocked & dish-appropriate stainless-steel bins simultaneously
    this.syncPrepBinGrid(state);

    this.isViewInteractive =
      state.dayPhase === 'open' &&
      !state.isPaused &&
      !state.isTransitioning &&
      state.activeView === 'prep' &&
      !state.customerPatience.abandoned;
    if (!this.isViewInteractive) {
      this.cancelActiveDrag();
    }

    this.orderTicket.setInteractiveEnabled(this.isViewInteractive);
    const ticketStatus = this.orderTicket.syncPlateProgress(this.plateState, false);
    this.backButton.setEnabled(this.isViewInteractive);
    this.serveButton.setEnabled(
      this.isViewInteractive &&
        state.orderStatus === 'accepted' &&
        canServePlate(this.plateState),
    );
    this.serveButton.setReadyHighlight(ticketStatus.allRequirementsMet);
    this.refreshActiveToolBadge();
    this.syncEquipmentStations();
    syncDomGameState({
      orderTicketExpanded: this.orderTicket.isExpanded(),
    });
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

  /**
   * Renders subtle, physical counter-surface architecture along the back stone ledge
   * dividing the Bengali prep counter into distinct culinary zones (Zone A Shells,
   * Zone B Solids & Garnishes, Zone C Tok & Liquids) without enclosing the open oak workspace.
   */
  private drawKitchenPhysicalZones(): void {
    const g = this.scene.add.graphics().setDepth(10);
    const ox = this.offsetX;

    // Zone A — Main Fuchka Station: warm hand-woven jute/bamboo pedestal mat on the left ledge
    const zoneA = KITCHEN_ZONE_BOUNDS.shells_station;
    const ax = ox + zoneA.x;
    const ay = 166;
    const aw = zoneA.width;
    const ah = 92;
    g.fillStyle(COLORS.PLUM_INK, 0.14);
    g.fillRoundedRect(ax + 2, ay + 4, aw, ah, 12);
    g.fillStyle(0xd9b078, 0.94);
    g.fillRoundedRect(ax, ay, aw, ah, 12);
    g.fillStyle(0xe5c18d, 0.92);
    g.fillRoundedRect(ax + 4, ay + 3, aw - 8, ah - 9, 9);
    // Subtle woven bamboo texture lines
    g.lineStyle(1.1, 0xb68a52, 0.48);
    for (let wy = ay + 14; wy < ay + ah - 12; wy += 12) {
      g.lineBetween(ax + 12, wy, ax + aw - 12, wy);
    }
    for (let wx = ax + 24; wx < ax + aw - 16; wx += 26) {
      g.lineBetween(wx, ay + 8, wx, ay + ah - 12);
    }
    g.lineStyle(2.2, COLORS.PLUM_INK, 0.85);
    g.strokeRoundedRect(ax, ay, aw, ah, 12);

    // Physical teak divider bar separating Zone A (Shells) from Zone B (Solids & Garnishes)
    this.drawTeakDivider(g, ox + 247, 166, 92);

    // Zone B — Solid Ingredients & Garnishes: low-profile honey-oak prep runner on the stone ledge
    const zoneB = KITCHEN_ZONE_BOUNDS.solids_garnishes;
    const bx = ox + zoneB.x;
    const by = 172;
    const bw = zoneB.width;
    const bh = 86;
    g.fillStyle(COLORS.PLUM_INK, 0.12);
    g.fillRoundedRect(bx + 2, by + 4, bw, bh, 10);
    g.fillStyle(0xd9ba8e, 0.88);
    g.fillRoundedRect(bx, by, bw, bh, 10);
    g.fillStyle(0xe8cfa8, 0.88);
    g.fillRoundedRect(bx + 3, by + 3, bw - 6, bh - 8, 8);
    g.lineStyle(1.8, 0x9b7650, 0.72);
    g.strokeRoundedRect(bx, by, bw, bh, 10);

    // Physical teak divider bar separating Zone B (Solids) from Zone C (Tok & Liquids)
    this.drawTeakDivider(g, ox + 875, 162, 96);

    // Zone C — Tok & Liquid Ingredients: warm terracotta-stoneware moisture drip mat on the right
    const zoneC = KITCHEN_ZONE_BOUNDS.tok_liquids;
    const cx = ox + zoneC.x;
    const cy = 166;
    const cw = zoneC.width;
    const ch = 92;
    g.fillStyle(COLORS.PLUM_INK, 0.14);
    g.fillRoundedRect(cx + 2, cy + 4, cw, ch, 12);
    g.fillStyle(0xb96c50, 0.88);
    g.fillRoundedRect(cx, cy, cw, ch, 12);
    g.fillStyle(0xd48d6f, 0.88);
    g.fillRoundedRect(cx + 4, cy + 3, cw - 8, ch - 9, 9);
    // Subtle glazed tile seam accent inside the liquid drip tray
    g.lineStyle(1.3, 0x99533b, 0.45);
    g.strokeRoundedRect(cx + 9, cy + 8, cw - 18, ch - 19, 6);
    g.lineStyle(2.2, COLORS.PLUM_INK, 0.85);
    g.strokeRoundedRect(cx, cy, cw, ch, 12);

    // Subtle engraved wooden shelf-edge zone markers along the front lip of the back ledge
    this.createZoneEdgeMarker(
      ox + zoneA.labelX,
      zoneA.labelY,
      zoneA.label,
      0x7a4a2a,
    );
    this.createZoneEdgeMarker(
      ox + zoneB.labelX,
      zoneB.labelY,
      zoneB.label,
      0x765136,
    );
    this.createZoneEdgeMarker(
      ox + zoneC.labelX,
      zoneC.labelY,
      zoneC.label,
      0x863f2c,
    );
  }

  private drawTeakDivider(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    height: number,
  ): void {
    g.fillStyle(COLORS.PLUM_INK, 0.16);
    g.fillRoundedRect(x - 1, y + 3, 8, height, 3);
    g.fillStyle(0x7c4c2f, 0.96);
    g.fillRoundedRect(x - 3, y, 8, height, 3);
    g.fillStyle(0xa46c47, 0.9);
    g.fillRect(x - 1, y + 2, 3, height - 4);
    g.lineStyle(1.5, COLORS.PLUM_INK, 0.82);
    g.strokeRoundedRect(x - 3, y, 8, height, 3);
  }

  private createZoneEdgeMarker(
    x: number,
    y: number,
    text: string,
    fillHex: number,
  ): void {
    const label = this.scene.add
      .text(0, 0, text, {
        fontFamily: FONTS.TITLE,
        fontSize: '9.5px',
        fontStyle: 'bold',
        color: '#FFF6E6',
        letterSpacing: 0.7,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const w = Math.ceil(label.width) + 16;
    const h = 15;
    const bg = this.scene.add.graphics();
    bg.fillStyle(fillHex, 0.94);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 5);
    bg.lineStyle(1.4, COLORS.PLUM_INK, 0.85);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 5);

    this.scene.add.container(x, y, [bg, label]).setDepth(16);
  }

  /**
   * Builds a compact wall-mounted teak wooden shelf plank with twin corbel brackets
   * and an engraved edge nameplate (shown dynamically when its culinary section has
   * unlocked ingredients, keeping Day 1 airy and late-game distinctly zoned).
   */
  private createUpperZoneShelf(
    localX: number,
    width: number,
    labelText: string,
    plankDarkHex: number,
    plankTopHex: number,
  ): Phaser.GameObjects.Container {
    const container = this.scene.add
      .container(this.offsetX + localX, 141)
      .setDepth(12)
      .setVisible(false);

    const g = this.scene.add.graphics();
    // Cast backsplash shadow beneath wooden plank
    g.fillStyle(COLORS.PLUM_INK, 0.18);
    g.fillRoundedRect(3, 7, width, 11, 4);

    // Twin wooden corbel support brackets underneath the shelf
    const leftBracketX = 22;
    const rightBracketX = width - 32;
    for (const bx of [leftBracketX, rightBracketX]) {
      g.fillStyle(plankDarkHex, 0.96);
      g.fillRoundedRect(bx, 11, 10, 12, 3);
      g.lineStyle(1.5, COLORS.PLUM_INK, 0.85);
      g.strokeRoundedRect(bx, 11, 10, 12, 3);
    }

    // Thick wooden plank front & warm top bevel
    g.fillStyle(plankDarkHex, 1);
    g.fillRoundedRect(0, 2, width, 12, 4);
    g.fillStyle(plankTopHex, 1);
    g.fillRoundedRect(2, 0, width - 4, 7, 3);
    g.lineStyle(2, COLORS.PLUM_INK, 0.9);
    g.strokeRoundedRect(0, 0, width, 14, 4);

    const plaqueText = this.scene.add
      .text(width / 2, 15, labelText, {
        fontFamily: FONTS.TITLE,
        fontSize: '8.2px',
        fontStyle: 'bold',
        color: '#FFF4DE',
        letterSpacing: 0.65,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const plaqueW = Math.ceil(plaqueText.width) + 12;
    const plaqueH = 11;
    const plaqueBg = this.scene.add.graphics();
    plaqueBg.fillStyle(COLORS.PLUM_INK, 0.88);
    plaqueBg.fillRoundedRect(
      width / 2 - plaqueW / 2,
      15 - plaqueH / 2,
      plaqueW,
      plaqueH,
      4,
    );

    container.add([g, plaqueBg, plaqueText]);
    return container;
  }

  private syncDishModeVisuals(): void {
    const isDoi = this.activeDishMode === 'doi_fuchka';

    // Update left plate stack visual & tag cleanly between round banana-leaf plates & oval Doi platters
    const targetTexture = isDoi
      ? ASSET_KEYS.PREP_DOI_PLATTER_BASE
      : ASSET_KEYS.PREP_PLATE_STACK;
    const targetScale = isDoi ? 0.28 : 0.6;
    if (this.plateStackImage.texture.key !== targetTexture) {
      this.plateStackImage.setTexture(targetTexture);
      this.plateStackImage.setScale(targetScale);
    }
    const targetTag = isDoi ? 'Doi Platter' : 'Plates';
    if (this.plateStackLabelText.text !== targetTag) {
      this.plateStackLabelText.setText(targetTag);
      const pillW = Math.max(70, this.plateStackLabelText.width + 18);
      const pillH = 22;
      this.plateStackLabelBg.clear();
      this.plateStackLabelBg.fillStyle(0xfff9ee, 0.94);
      this.plateStackLabelBg.fillRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9);
      this.plateStackLabelBg.lineStyle(2, COLORS.PLUM_INK, 0.9);
      this.plateStackLabelBg.strokeRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9);
    }

    this.emptyMatPromptText.setText(
      isDoi
        ? 'Tap or drag a Doi Platter here'
        : 'Tap or drag a serving plate here',
    );
  }

  /**
   * Positions every unlocked, dish-appropriate physical kitchen container inside its
   * designated culinary zone and toggles upper wooden shelves cleanly as items unlock.
   */
  private syncPrepBinGrid(state: RestaurantState): void {
    const placements = computePrepGridPlacements(
      this.activeDishMode,
      state.shopProgress.unlockedIngredients,
    );
    const placementById = new Map(placements.map((p) => [p.id, p]));

    let hasUpperSpices = false;
    let hasUpperSolids = false;
    let hasUpperTok = false;

    for (const [id, node] of this.ingredientBins.entries()) {
      const slot = placementById.get(id);
      if (slot) {
        node.baseY = slot.localY;
        node.container.setX(this.offsetX + slot.localX);
        node.container.setY(
          this.activeTool === id ? slot.localY - 5 : slot.localY,
        );
        node.container.setVisible(true);

        if (slot.shelfTier === 'upper_spice') {
          if (slot.zone === 'spices_seasonings') {
            hasUpperSpices = true;
          } else if (slot.zone === 'solids_garnishes') {
            hasUpperSolids = true;
          } else if (slot.zone === 'tok_liquids') {
            hasUpperTok = true;
          }
        }

        // Show subtle emerald garden credit badge ONLY when harvested free portions > 0
        const expenseType = prepToolToExpenseType(id);
        const freeCredits = getGardenCreditsForExpense(
          state.gardenProgress,
          expenseType,
        );
        if (freeCredits > 0) {
          const textStr = `🌿${freeCredits}`;
          if (node.gardenBadgeText.text !== textStr) {
            node.gardenBadgeText.setText(textStr);
            const bw = Math.max(30, Math.ceil(node.gardenBadgeText.width) + 10);
            const bh = 16;
            node.gardenBadgeBg.clear();
            node.gardenBadgeBg.fillStyle(0x3f8538, 0.96);
            node.gardenBadgeBg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 7);
            node.gardenBadgeBg.lineStyle(1.6, COLORS.PLUM_INK, 0.95);
            node.gardenBadgeBg.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, 7);
          }
          node.gardenBadgeContainer.setVisible(true);
        } else {
          node.gardenBadgeContainer.setVisible(false);
        }
      } else {
        node.container.setVisible(false);
        if (this.activeTool === id) {
          this.activeTool = null;
        }
      }
    }

    this.upperSpicesShelf.setVisible(hasUpperSpices);
    this.upperSolidsShelf.setVisible(hasUpperSolids);
    this.upperTokShelf.setVisible(hasUpperTok);

    // Show Brass Tok trivet halo only when Tamarind Tok pot is visible in Classic mode
    if (!placementById.has('tamarind_tok')) {
      this.kitchenBrassTokHalo.setVisible(false);
    }

    this.updateSelectedBinHighlights();
  }

  private createIngredientBin(def: PrepIngredientDefinition): IngredientBinNode {
    const fixed = getFixedIngredientPlacement(def.id);
    const worldX = this.offsetX + fixed.localX;
    const worldY = fixed.localY;
    const container = this.scene.add.container(worldX, worldY).setDepth(22);

    const isHeroShells = def.id === 'shells';
    const isHeroTok = def.id === 'tamarind_tok' || def.id === 'sweet_yogurt';
    const isUpperTier = fixed.shelfTier === 'upper_spice';
    const binW = fixed.width;
    const binH = fixed.height;

    // Grounded elliptical contact shadow resting directly on the wooden/stone shelf
    const shadowW = isHeroShells ? 148 : isHeroTok ? 124 : isUpperTier ? 74 : 104;
    const shadowH = isHeroShells ? 32 : isHeroTok ? 28 : isUpperTier ? 16 : 22;
    const shadowY = isHeroShells ? 26 : isHeroTok ? 24 : isUpperTier ? 17 : 20;
    const shadow = this.scene.add.ellipse(
      1,
      shadowY,
      shadowW,
      shadowH,
      COLORS.PLUM_INK,
      0.22,
    );

    // Subtle warm marigold halo ring shown ONLY when this physical container is selected
    const selectRing = this.scene.add.graphics();
    const ringW = shadowW + 24;
    const ringH = shadowH + 22;
    selectRing.fillStyle(0xffe184, 0.44);
    selectRing.fillEllipse(0, shadowY - 4, ringW, ringH);
    selectRing.lineStyle(3.2, 0xd47d1e, 1);
    selectRing.strokeEllipse(0, shadowY - 4, ringW, ringH);
    selectRing.setVisible(false);

    // Physical hand-drawn container artwork scaled naturally to reflect culinary hierarchy
    const artOffsetY = isHeroShells
      ? -13
      : isHeroTok
        ? -12
        : isUpperTier
          ? -10
          : -10;
    const maxArtW = isHeroShells
      ? 172
      : isHeroTok
        ? 144
        : isUpperTier
          ? 84
          : 116;
    const maxArtH = isHeroShells
      ? 94
      : isHeroTok
        ? 84
        : isUpperTier
          ? 52
          : 72;
    const image = this.scene.add.image(0, artOffsetY, def.binTextureKey);
    const baseScale = Math.min(maxArtW / image.width, maxArtH / image.height);
    image.setScale(baseScale);

    // Compact warm parchment tag tucked neatly inside the zone mat (clear of dark shelf plaques)
    const labelInset = isHeroShells
      ? 20
      : isHeroTok
        ? 17
        : isUpperTier
          ? 12
          : 14;
    const labelY = Math.round(binH / 2 - labelInset);
    const labelText = this.scene.add
      .text(0, labelY, def.label, {
        fontFamily: FONTS.UI,
        fontSize: isHeroShells ? '11.5px' : isUpperTier ? '9.8px' : '10.5px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const pillW = Math.min(binW - 6, Math.max(66, Math.ceil(labelText.width) + 14));
    const pillH = isHeroShells ? 17 : 15;
    const labelBg = this.scene.add.graphics();
    labelBg.fillStyle(0xfff9ee, 0.96);
    labelBg.fillRoundedRect(-pillW / 2, labelY - pillH / 2, pillW, pillH, 6);
    labelBg.lineStyle(1.5, COLORS.PLUM_INK, 0.78);
    labelBg.strokeRoundedRect(-pillW / 2, labelY - pillH / 2, pillW, pillH, 6);

    // Subtle free-use garden credit badge tucked at top-right of container (hidden when 0)
    const gardenBadgeBg = this.scene.add.graphics();
    const gardenBadgeText = this.scene.add
      .text(0, 0, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '9.5px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const gardenBadgeContainer = this.scene.add
      .container(
        Math.round(binW / 2 - 14),
        Math.round(-binH / 2 + (isUpperTier ? 8 : 11)),
        [gardenBadgeBg, gardenBadgeText],
      )
      .setVisible(false);

    const hitZone = this.scene.add
      .zone(0, 0, binW, binH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    container.add([
      shadow,
      selectRing,
      image,
      labelBg,
      labelText,
      gardenBadgeContainer,
      hitZone,
    ]);

    hitZone.on('pointerover', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: baseScale * 1.07,
        scaleY: baseScale * 1.07,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: baseScale,
        scaleY: baseScale,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isViewInteractive || !container.visible) return;

      // Immediate tactile press acknowledgement (especially helpful on touchscreens)
      this.scene.tweens.killTweensOf(image);
      image.setScale(baseScale * 0.93);

      const startX = pointer.worldX;
      const startY = pointer.worldY;
      let dragStarted = false;

      const restoreScale = (): void => {
        this.scene.tweens.killTweensOf(image);
        this.scene.tweens.add({
          targets: image,
          scaleX: baseScale,
          scaleY: baseScale,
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
        if (!this.isViewInteractive) {
          cleanupListeners();
          restoreScale();
          return;
        }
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
        if (!dragStarted && this.isViewInteractive) {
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
      baseScale,
      selectRing,
      gardenBadgeContainer,
      gardenBadgeBg,
      gardenBadgeText,
      baseY: worldY,
    };
  }

  private createPlateStack(): {
    container: Phaser.GameObjects.Container;
    image: Phaser.GameObjects.Image;
    labelText: Phaser.GameObjects.Text;
    labelBg: Phaser.GameObjects.Graphics;
  } {
    const worldX = this.offsetX + PLATE_STACK_X;
    const worldY = PLATE_STACK_Y;
    const container = this.scene.add.container(worldX, worldY).setDepth(24);

    const shadow = this.scene.add.ellipse(2, 46, 126, 34, COLORS.PLUM_INK, 0.16);
    const image = this.scene.add
      .image(0, 0, ASSET_KEYS.PREP_PLATE_STACK)
      .setScale(0.6);

    const labelText = this.scene.add
      .text(0, 0, 'Plates', {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const pillW = Math.max(70, labelText.width + 18);
    const pillH = 22;
    const labelBg = this.scene.add.graphics();
    labelBg.fillStyle(0xfff9ee, 0.94);
    labelBg.fillRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9);
    labelBg.lineStyle(2, COLORS.PLUM_INK, 0.9);
    labelBg.strokeRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9);
    const label = this.scene.add.container(0, 62, [labelBg, labelText]);

    const hitZone = this.scene.add
      .zone(0, 4, 146, 138)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    container.add([shadow, image, label, hitZone]);

    const getBaseScale = (): number =>
      this.activeDishMode === 'doi_fuchka' ? 0.28 : 0.6;

    hitZone.on('pointerover', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      const base = getBaseScale();
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: base * 1.055,
        scaleY: base * 1.055,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      const base = getBaseScale();
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: base,
        scaleY: base,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isViewInteractive) return;

      const base = getBaseScale();
      this.scene.tweens.killTweensOf(image);
      image.setScale(base * 0.94);

      const startX = pointer.worldX;
      const startY = pointer.worldY;
      let dragStarted = false;

      const restoreScale = (): void => {
        const currentBase = getBaseScale();
        this.scene.tweens.killTweensOf(image);
        this.scene.tweens.add({
          targets: image,
          scaleX: currentBase,
          scaleY: currentBase,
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
        if (!this.isViewInteractive) {
          cleanupListeners();
          restoreScale();
          return;
        }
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
        if (!dragStarted && this.isViewInteractive) {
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

    return { container, image, labelText, labelBg };
  }

  private createTrashBin(): {
    container: Phaser.GameObjects.Container;
    image: Phaser.GameObjects.Image;
    highlight: Phaser.GameObjects.Graphics;
  } {
    const worldX = this.offsetX + TRASH_BIN_X;
    const worldY = TRASH_BIN_Y;
    const container = this.scene.add.container(worldX, worldY).setDepth(24);

    const shadow = this.scene.add.ellipse(2, 46, 94, 28, COLORS.PLUM_INK, 0.18);

    const highlight = this.scene.add.graphics();
    highlight.fillStyle(0xf2a596, 0.36);
    highlight.fillCircle(0, 0, 62);
    highlight.lineStyle(3, 0xc73e3a, 0.88);
    highlight.strokeCircle(0, 0, 62);
    highlight.setVisible(false);

    const image = this.scene.add
      .image(0, 0, ASSET_KEYS.PREP_TRASH_BIN)
      .setScale(0.56);

    const label = this.createEquipmentTag('Trash', 0, 56);

    const hitZone = this.scene.add
      .zone(0, 4, 118, 126)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    container.add([shadow, highlight, image, label, hitZone]);

    hitZone.on('pointerover', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.61,
        scaleY: 0.61,
        duration: getMotionDuration(95, this.reducedMotion, 35),
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.56,
        scaleY: 0.56,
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
    const worldX = this.offsetX + ORDER_TICKET_X;
    const worldY = 668;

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
            scaleX: overTrash ? 0.64 : 0.56,
            scaleY: overTrash ? 0.64 : 0.56,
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

  private isPlatterWideDoiTool(toolId: PrepToolId | null): boolean {
    if (!toolId) return false;
    return (
      isDoiSauceTool(toolId) ||
      isDoiPlatterToppingTool(toolId) ||
      toolId === 'onion' ||
      toolId === 'cilantro' ||
      toolId === 'chili' ||
      toolId === 'bhaja_masala' ||
      toolId === 'black_salt'
    );
  }

  private updateDragTargetHover(
    toolId: PrepToolId,
    worldX: number,
    worldY: number,
  ): void {
    if (!this.plateState.hasPlate) return;

    const isDoiPlatter = getPlateDishType(this.plateState) === 'doi_fuchka';
    let hoveredSlot: number | null = null;
    let hoveringKatori = false;
    let hoveringPlatter = false;

    if (isDoiPlatter && this.isPlatterWideDoiTool(toolId)) {
      hoveringPlatter = this.plateView.isOverPlate(worldX, worldY);
    } else if (toolId === 'tamarind_tok' || isTokAdditionTool(toolId)) {
      hoveringKatori =
        this.plateView.isOverKatori(worldX, worldY) ||
        this.plateView.isOverPlate(worldX, worldY);
    } else {
      const snapRadius = getActiveShopModifiers(this.restaurantState).prepSnapRadiusPx;
      hoveredSlot = this.plateView.findNearestSlot(worldX, worldY, snapRadius);
    }

    if (
      hoveredSlot !== this.lastHoverSlot ||
      hoveringKatori !== this.lastHoverKatori ||
      hoveringPlatter !== this.lastHoverPlatter
    ) {
      this.lastHoverSlot = hoveredSlot;
      this.lastHoverKatori = hoveringKatori;
      this.lastHoverPlatter = hoveringPlatter;
      this.plateView.setValidTargets(
        getValidPrepTargets(this.plateState, toolId),
        hoveredSlot,
        hoveringKatori,
        hoveringPlatter,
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
    this.lastHoverPlatter = false;
    this.lastOverTrash = false;
    this.lastOverEmptyMat = false;

    let textureKey: string;
    let scale: number;
    if (payload.kind === 'plate') {
      if (this.activeDishMode === 'doi_fuchka') {
        textureKey = ASSET_KEYS.PREP_DOI_PLATTER_BASE;
        scale = 0.42;
      } else {
        textureKey = ASSET_KEYS.PREP_PLATE_BASE;
        scale = 0.62;
      }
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
    this.lastHoverPlatter = false;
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
    this.trashImage.setScale(TRASH_BASE_SCALE).setAngle(0);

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
    this.syncEquipmentStations();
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
    const targetDish = this.restaurantState.activeOrder.spec.dish ?? 'classic_fuchka';
    const result = placeServingPlate(this.plateState, targetDish);
    if (!result.changed) {
      uiSound.playInvalidAction();
      this.showHint(
        targetDish === 'doi_fuchka'
          ? 'A Doi Platter is already on the mat!'
          : 'A serving plate is already on the mat!',
        'warning',
      );
      return;
    }
    this.plateState = result.state;
    this.activeDishMode = targetDish;
    uiSound.playPlatePlace();

    if (animateGlideFromStack) {
      playPlateGlideEffect(
        this.scene,
        this.offsetX + PLATE_STACK_X,
        PLATE_STACK_Y,
        this.offsetX + PLATE_CENTER_X,
        PLATE_CENTER_Y,
        { reducedMotion: this.reducedMotion, dishType: targetDish },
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

    const isDoiPlatter = getPlateDishType(this.plateState) === 'doi_fuchka';

    // 0. On a Doi Fuchka platter, platter-wide tools (Sweet Doi, Chutney, Sev, Cucumber, garnishes)
    //    apply cleanly across the entire platter even if tapped right over a shell!
    if (isDoiPlatter && this.isPlatterWideDoiTool(this.activeTool)) {
      this.applyDoiPlatterTool(this.activeTool!);
      return;
    }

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
        } else if (isDoiPlatter) {
          if ((this.plateState.doiLevel ?? 0) === 0) {
            this.showHint(
              'Select Sweet Doi to spoon chilled yogurt over the filled shells.',
              'info',
            );
          } else if ((this.plateState.chutneyLevel ?? 0) === 0) {
            this.showHint(
              'Drizzle Tamarind Chutney from the prep bins, or add Crunchy Sev & garnishes.',
              'info',
            );
          } else {
            this.showHint(
              'Add any finishing garnishes from the prep bins, then Serve Order!',
              'info',
            );
          }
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
    if (getPlateDishType(this.plateState) === 'doi_fuchka') return;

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

    const isDoiPlatter = getPlateDishType(this.plateState) === 'doi_fuchka';

    if (this.activeTool === 'shells') {
      const nextEmpty = this.plateState.slots.find((s) => s.stage === 'empty');
      const result = placeShellInNextEmptySlot(this.plateState);
      if (result.changed) {
        this.plateState = result.state;
        this.emitIngredientUsed('shell', 'shell');
        uiSound.playShellPlace();
        if (nextEmpty) {
          this.triggerShellFlight(nextEmpty.index);
        }
        this.syncPlateUI(true);
      } else if (result.feedback) {
        uiSound.playInvalidAction();
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    if (isDoiPlatter && this.isPlatterWideDoiTool(this.activeTool)) {
      this.applyDoiPlatterTool(this.activeTool!);
      return;
    }

    if (!isDoiPlatter && this.activeTool === 'tamarind_tok') {
      const katoriPos = this.plateView.getKatoriWorldPosition();
      this.applyTokPour(katoriPos.x, katoriPos.y);
    } else if (!isDoiPlatter && isTokAdditionTool(this.activeTool)) {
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
        this.showHint(
          this.activeDishMode === 'doi_fuchka'
            ? 'Place a Doi Platter onto the mat first!'
            : 'Place a serving plate onto the mat first!',
          'warning',
        );
      }
      return;
    }

    const isDoiPlatter = getPlateDishType(this.plateState) === 'doi_fuchka';

    // Doi Fuchka platter-wide sauces & toppings drop cleanly anywhere over the oval platter
    if (isDoiPlatter && this.isPlatterWideDoiTool(toolId)) {
      if (this.plateView.isOverPlate(worldX, worldY)) {
        this.applyDoiPlatterTool(toolId);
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
          this.emitIngredientUsed('shell', 'shell');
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

  private applyDoiPlatterTool(toolId: PrepToolId): void {
    const cx = this.offsetX + PLATE_CENTER_X;
    const cy = PLATE_CENTER_Y;

    if (toolId === 'sweet_yogurt') {
      const result = applySweetDoi(this.plateState);
      if (result.changed) {
        this.plateState = result.state;
        this.emitIngredientUsed('sweet_yogurt', 'platter');
        const isExtra = (this.plateState.doiLevel ?? 0) >= 2;
        uiSound.playDoiSpoon(isExtra);
        playDoiSpoonEffect(this.scene, cx, cy, isExtra, {
          reducedMotion: this.reducedMotion,
        });
        this.syncPlateUI(true);
      } else if (result.feedback) {
        uiSound.playInvalidAction();
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    if (toolId === 'tamarind_chutney') {
      const result = applyTamarindChutney(this.plateState);
      if (result.changed) {
        this.plateState = result.state;
        this.emitIngredientUsed('tamarind_chutney', 'platter');
        const isExtra = (this.plateState.chutneyLevel ?? 0) >= 2;
        uiSound.playChutneyDrizzle(isExtra);
        playChutneyDrizzleEffect(this.scene, cx, cy, isExtra, {
          reducedMotion: this.reducedMotion,
        });
        this.syncPlateUI(true);
      } else if (result.feedback) {
        uiSound.playInvalidAction();
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    if (
      toolId === 'sev_bhujia' ||
      toolId === 'crisp_cucumber' ||
      toolId === 'onion' ||
      toolId === 'cilantro' ||
      toolId === 'chili' ||
      toolId === 'bhaja_masala' ||
      toolId === 'black_salt'
    ) {
      const topping = toolId as PlatterToppingType;
      const result = applyPlatterTopping(this.plateState, topping);
      if (result.changed) {
        this.plateState = result.state;
        this.emitIngredientUsed(topping, 'platter');
        if (topping === 'sev_bhujia') {
          uiSound.playSevSprinkle();
        } else if (topping === 'crisp_cucumber') {
          uiSound.playCucumberScatter();
        } else {
          const isExtraSpicy =
            topping === 'chili' &&
            (this.plateState.platterToppings?.chiliLevel ?? 0) >= 2;
          uiSound.playGarnishSprinkle(topping, isExtraSpicy);
        }
        playPlatterToppingEffect(this.scene, cx, cy, topping, {
          reducedMotion: this.reducedMotion,
        });
        this.syncPlateUI(true);
      } else if (result.feedback) {
        uiSound.playInvalidAction();
        this.showHint(result.feedback, 'warning');
      }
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

  private emitIngredientUsed(
    ingredient: IngredientExpenseType,
    usageContext: IngredientUsageContext,
    quantity = 1,
  ): void {
    const safeQuantity = Math.max(1, Math.floor(quantity));
    this.prepActionSeq += 1;
    const actionId = `d${this.restaurantState.dayNumber}_o${this.restaurantState.activeOrder.id}_${this.prepActionSeq}`;
    this.callbacks.onIngredientUsed?.(
      ingredient,
      usageContext,
      actionId,
      safeQuantity,
    );
  }

  private applyShellPlacement(slotIndex: number, animateFlight: boolean): void {
    const result = placeShellInSlot(this.plateState, slotIndex);
    if (result.changed) {
      this.plateState = result.state;
      this.emitIngredientUsed('shell', 'shell');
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
    const equipLevels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(equipLevels);

    if (toolId === 'aloo_chola') {
      if (caps.manualFillBatchSize > 1) {
        const batch = fillMultipleShells(
          this.plateState,
          caps.manualFillBatchSize,
          slotIndex,
        );
        if (batch.changed) {
          this.plateState = batch.state;
          this.emitIngredientUsed('aloo_chola', 'shell', batch.appliedCount);
          uiSound.playFillingMachineDispense(batch.appliedCount);
          this.equipmentStations.playActivatePulse('filling_station');
          batch.affectedSlots.forEach((idx, i) => {
            const pos = this.plateView.getSlotWorldPosition(idx);
            const delay = this.reducedMotion
              ? 0
              : Math.round(i * 42 * caps.fillAnimSpeedMultiplier);
            if (delay === 0) {
              playScoopFillEffect(this.scene, pos.x, pos.y, {
                reducedMotion: this.reducedMotion,
              });
            } else {
              this.scene.time.delayedCall(delay, () => {
                playScoopFillEffect(this.scene, pos.x, pos.y, {
                  reducedMotion: this.reducedMotion,
                });
              });
            }
          });
          this.syncPlateUI(true);
        } else if (batch.feedback) {
          uiSound.playInvalidAction();
          this.plateView.playSlotInvalidNudge(slotIndex);
          this.showHint(batch.feedback, 'warning');
        }
        return;
      }

      const result = fillShellInSlot(this.plateState, slotIndex);
      if (result.changed) {
        this.plateState = result.state;
        this.emitIngredientUsed('aloo_chola', 'shell');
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
      if (caps.manualGarnishBatchSize > 1) {
        const batch = applyGarnishBatch(
          this.plateState,
          toolId,
          caps.manualGarnishBatchSize,
          slotIndex,
        );
        if (batch.changed) {
          this.plateState = batch.state;
          this.emitIngredientUsed(toolId, 'shell', batch.appliedCount);
          const updatedSlot = this.plateState.slots[slotIndex];
          const isExtraSpicy =
            toolId === 'chili' && (updatedSlot?.chiliLevel ?? 0) >= 2;
          uiSound.playGarnishSprinkle(toolId, isExtraSpicy);
          this.equipmentStations.playActivatePulse('garnish_board');
          batch.affectedSlots.forEach((idx, i) => {
            const pos = this.plateView.getSlotWorldPosition(idx);
            const delay = this.reducedMotion ? 0 : i * 35;
            if (delay === 0) {
              playGarnishSprinkleEffect(this.scene, pos.x, pos.y, toolId, {
                reducedMotion: this.reducedMotion,
              });
            } else {
              this.scene.time.delayedCall(delay, () => {
                playGarnishSprinkleEffect(this.scene, pos.x, pos.y, toolId, {
                  reducedMotion: this.reducedMotion,
                });
              });
            }
          });
          this.syncPlateUI(true);
        } else if (batch.feedback) {
          uiSound.playInvalidAction();
          this.plateView.playSlotInvalidNudge(slotIndex);
          this.showHint(batch.feedback, 'warning');
        }
        return;
      }

      const result = applyGarnishToSlot(this.plateState, slotIndex, toolId);
      if (result.changed) {
        this.plateState = result.state;
        this.emitIngredientUsed(toolId, 'shell');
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

  // -------------------------------------------------------------------------
  // Task 015 — Physical Kitchen Equipment Controlled Automation Handlers
  // -------------------------------------------------------------------------

  private syncEquipmentStations(): void {
    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const activeTokInfusion: TokAdditionType | null = isTokAdditionTool(
      this.activeTool,
    )
      ? this.activeTool
      : null;

    this.equipmentStations.sync({
      levels,
      dishMode: this.activeDishMode,
      activeTool: this.activeTool,
      activeTokInfusion,
      interactive: this.isViewInteractive,
      reducedMotion: this.reducedMotion,
    });
  }

  private handleEquipmentStageShells(): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        'equip_shell_stage',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (caps.shellStageBatchSize <= 0) return;

    const hasEmpty = this.plateState.slots.some((s) => s.stage === 'empty');
    const hasWhole = this.plateState.slots.some((s) => s.stage === 'whole');
    if (
      this.plateState.hasPlate &&
      !hasEmpty &&
      hasWhole &&
      caps.shellCrackBatchSize > 0
    ) {
      this.handleEquipmentCrackShells();
      return;
    }

    const result = stageMultipleShells(this.plateState, caps.shellStageBatchSize);
    if (!result.changed) {
      uiSound.playInvalidAction();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    this.emitIngredientUsed('shell', 'shell', result.appliedCount);
    uiSound.playShellRackStage(result.appliedCount);
    this.equipmentStations.playActivatePulse('shell_staging_rack');

    const origin = this.equipmentStations.getStationWorldPosition('shell_staging_rack');
    result.affectedSlots.forEach((slotIdx, i) => {
      const dest = this.plateView.getSlotWorldPosition(slotIdx);
      const natural = getSlotNaturalTransform(slotIdx);
      const delay = this.reducedMotion ? 0 : i * 38;
      const runFlight = (): void => {
        playShellFlightEffect(
          this.scene,
          origin.x,
          origin.y - 8,
          dest.x,
          dest.y,
          natural.shellAngleDeg,
          { reducedMotion: this.reducedMotion },
        );
      };
      if (delay === 0) {
        runFlight();
      } else {
        this.scene.time.delayedCall(delay, runFlight);
      }
    });

    this.syncPlateUI(true);
  }

  private handleEquipmentCrackShells(): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        'equip_shell_crack',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (caps.shellCrackBatchSize <= 0) return;

    const result = crackMultipleShells(this.plateState, caps.shellCrackBatchSize);
    if (!result.changed) {
      uiSound.playInvalidAction();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    uiSound.playShellCrack();
    this.equipmentStations.playActivatePulse('shell_staging_rack');

    result.affectedSlots.forEach((slotIdx, i) => {
      const pos = this.plateView.getSlotWorldPosition(slotIdx);
      const delay = this.reducedMotion ? 0 : i * 36;
      const runCrack = (): void => {
        playShellCrackEffect(this.scene, pos.x, pos.y, {
          reducedMotion: this.reducedMotion,
        });
      };
      if (delay === 0) {
        runCrack();
      } else {
        this.scene.time.delayedCall(delay, runCrack);
      }
    });

    this.syncPlateUI(true);
  }

  private handleEquipmentFillShells(): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        'equip_filling_station',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (caps.fillingStationBatchSize <= 0) return;

    const result = fillMultipleShells(
      this.plateState,
      caps.fillingStationBatchSize,
    );
    if (!result.changed) {
      uiSound.playInvalidAction();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    this.emitIngredientUsed('aloo_chola', 'shell', result.appliedCount);
    uiSound.playFillingMachineDispense(result.appliedCount);
    this.equipmentStations.playActivatePulse('filling_station');

    result.affectedSlots.forEach((slotIdx, i) => {
      const pos = this.plateView.getSlotWorldPosition(slotIdx);
      const delay = this.reducedMotion
        ? 0
        : Math.round(i * 42 * caps.fillAnimSpeedMultiplier);
      const runScoop = (): void => {
        playScoopFillEffect(this.scene, pos.x, pos.y, {
          reducedMotion: this.reducedMotion,
        });
      };
      if (delay === 0) {
        runScoop();
      } else {
        this.scene.time.delayedCall(delay, runScoop);
      }
    });

    this.syncPlateUI(true);
  }

  private handleEquipmentGarnishBatch(): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        'equip_garnish_board',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (caps.garnishBoardBatchSize <= 0) return;

    const tool = this.activeTool;
    const isDoiPlatter =
      this.plateState.hasPlate &&
      getPlateDishType(this.plateState) === 'doi_fuchka';

    if (isDoiPlatter) {
      if (
        tool === 'sev_bhujia' ||
        tool === 'crisp_cucumber' ||
        tool === 'onion' ||
        tool === 'cilantro' ||
        tool === 'chili' ||
        tool === 'bhaja_masala' ||
        tool === 'black_salt'
      ) {
        this.equipmentStations.playActivatePulse('garnish_board');
        this.applyDoiPlatterTool(tool);
        return;
      }
      uiSound.playInvalidAction();
      this.showHint(
        'Select a platter topping (Sev, Cucumber, Onion, Cilantro, Chili, Masala, or Salt) first!',
        'info',
      );
      return;
    }

    const classicGarnishes: readonly GarnishType[] = [
      'onion',
      'cilantro',
      'chili',
      'bhaja_masala',
      'black_salt',
      'boiled_egg',
      'mustard_oil',
      'naga_chili',
    ];
    if (!tool || !classicGarnishes.includes(tool as GarnishType)) {
      uiSound.playInvalidAction();
      this.showHint(
        'Select a garnish from the shelf (Onion, Cilantro, Chili, Masala, Egg, etc.) first!',
        'info',
      );
      return;
    }

    const garnish = tool as GarnishType;
    const result = applyGarnishBatch(
      this.plateState,
      garnish,
      caps.garnishBoardBatchSize,
    );
    if (!result.changed) {
      uiSound.playInvalidAction();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    this.emitIngredientUsed(garnish, 'shell', result.appliedCount);
    uiSound.playGarnishBoardBatch(garnish);
    this.equipmentStations.playActivatePulse('garnish_board');

    result.affectedSlots.forEach((slotIdx, i) => {
      const pos = this.plateView.getSlotWorldPosition(slotIdx);
      const delay = this.reducedMotion ? 0 : i * 32;
      const runSprinkle = (): void => {
        playGarnishSprinkleEffect(this.scene, pos.x, pos.y, garnish, {
          reducedMotion: this.reducedMotion,
        });
      };
      if (delay === 0) {
        runSprinkle();
      } else {
        this.scene.time.delayedCall(delay, runSprinkle);
      }
    });

    this.syncPlateUI(true);
  }

  private handleEquipmentDispenseTok(targetLevel: 1 | 2): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        `equip_tok_${targetLevel}`,
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (targetLevel === 1 && !caps.tokQuick1x) return;
    if (targetLevel === 2 && !caps.tokQuick2x) return;

    const result = dispenseTamarindTok(this.plateState, targetLevel);
    if (!result.changed) {
      uiSound.playInvalidAction();
      this.plateView.playKatoriInvalidNudge();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    if (result.tokPortionsAdded > 0) {
      this.emitIngredientUsed('tok_pour', 'pour', result.tokPortionsAdded);
    }
    const isExtra = this.plateState.tokLevel >= 2;
    uiSound.playTokDispenserPour(isExtra);
    this.equipmentStations.playActivatePulse('tok_dispenser');
    const katoriPos = this.plateView.getKatoriWorldPosition();
    playTokPourEffect(this.scene, katoriPos.x, katoriPos.y, isExtra, {
      reducedMotion: this.reducedMotion,
    });
    this.syncPlateUI(true);
  }

  private handleEquipmentDispenseTokInfusion(): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        'equip_tok_infusion',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (!caps.tokInfusionAssist) return;

    if (!isTokAdditionTool(this.activeTool)) {
      uiSound.playInvalidAction();
      this.showHint(
        'Select Lime, Fresh Mint, or Khejur Gur from the shelf to pour infused tok!',
        'info',
      );
      return;
    }

    const infusion = this.activeTool;
    const result = dispenseTamarindTokWithInfusion(this.plateState, infusion);
    if (!result.changed) {
      uiSound.playInvalidAction();
      this.plateView.playKatoriInvalidNudge();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    if (result.tokPortionsAdded > 0) {
      this.emitIngredientUsed('tok_pour', 'pour', result.tokPortionsAdded);
    }
    if (result.infusionAdded) {
      this.emitIngredientUsed(result.infusionAdded, 'infusion', 1);
    }

    const katoriPos = this.plateView.getKatoriWorldPosition();
    if (result.tokPortionsAdded > 0) {
      uiSound.playTokDispenserPour(false);
      playTokPourEffect(this.scene, katoriPos.x, katoriPos.y, false, {
        reducedMotion: this.reducedMotion,
      });
    }
    if (result.infusionAdded) {
      uiSound.playTokInfusion(result.infusionAdded);
      playTokInfusionEffect(
        this.scene,
        katoriPos.x,
        katoriPos.y,
        result.infusionAdded,
        { reducedMotion: this.reducedMotion },
      );
    }
    this.equipmentStations.playActivatePulse('tok_dispenser');
    if (result.feedback) {
      this.showHint(result.feedback, 'success');
    }
    this.syncPlateUI(true);
  }

  private handleEquipmentDispenseDoi(targetLevel: 1 | 2): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        `equip_doi_${targetLevel}`,
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (targetLevel === 1 && !caps.doiQuick1x) return;
    if (targetLevel === 2 && !caps.doiQuick2x) return;

    const result = dispenseSweetDoi(this.plateState, targetLevel);
    if (!result.changed) {
      uiSound.playInvalidAction();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    if (result.portionsAdded > 0) {
      this.emitIngredientUsed('sweet_yogurt', 'platter', result.portionsAdded);
    }
    const isExtra = (this.plateState.doiLevel ?? 0) >= 2;
    uiSound.playDoiChillerDispense(isExtra);
    this.equipmentStations.playActivatePulse('doi_chiller');
    playDoiSpoonEffect(
      this.scene,
      this.offsetX + PLATE_CENTER_X,
      PLATE_CENTER_Y,
      isExtra,
      { reducedMotion: this.reducedMotion },
    );
    this.syncPlateUI(true);
  }

  private handleEquipmentDispenseChutney(): void {
    if (!this.isViewInteractive) return;
    if (
      !this.throttleGuard.tryAcquire(
        'equip_doi_chutney',
        PREP_FEEDBACK_CONFIG.SAME_TARGET_DEBOUNCE_MS,
      )
    ) {
      return;
    }

    const levels = getActiveKitchenEquipmentLevels(this.restaurantState);
    const caps = getKitchenEquipmentCapabilities(levels);
    if (!caps.doiChutneySpout) return;

    const targetLevel: 1 | 2 = (this.plateState.chutneyLevel ?? 0) < 1 ? 1 : 2;
    const result = dispenseTamarindChutney(this.plateState, targetLevel);
    if (!result.changed) {
      uiSound.playInvalidAction();
      if (result.feedback) {
        this.showHint(result.feedback, 'warning');
      }
      return;
    }

    this.plateState = result.state;
    if (result.portionsAdded > 0) {
      this.emitIngredientUsed(
        'tamarind_chutney',
        'platter',
        result.portionsAdded,
      );
    }
    const isExtra = (this.plateState.chutneyLevel ?? 0) >= 2;
    uiSound.playChutneyDrizzle(isExtra);
    this.equipmentStations.playActivatePulse('doi_chiller');
    playChutneyDrizzleEffect(
      this.scene,
      this.offsetX + PLATE_CENTER_X,
      PLATE_CENTER_Y,
      isExtra,
      { reducedMotion: this.reducedMotion },
    );
    this.syncPlateUI(true);
  }

  private applyTokPour(worldX: number, worldY: number): void {
    const result = pourTamarindTok(this.plateState);
    if (result.changed) {
      this.plateState = result.state;
      this.emitIngredientUsed('tok_pour', 'pour');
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
      this.emitIngredientUsed(addition, 'infusion');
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
        this.activeDishMode === 'doi_fuchka'
          ? 'Place a Doi Platter and prepare at least one fuchka before serving!'
          : 'Place a plate and prepare at least one fuchka before serving!',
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
    this.feedbackToast.show(this.offsetX + PLATE_CENTER_X, 616, message, tone);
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
      activeDish: this.activeDishMode,
      plateDish: getPlateDishType(this.plateState),
      plateHasPlate: this.plateState.hasPlate,
      plateShells: getPlacedShellCount(this.plateState),
      plateFilled: getFilledShellCount(this.plateState),
      plateTok: this.plateState.tokLevel,
      plateDoi: this.plateState.doiLevel ?? 0,
      plateChutney: this.plateState.chutneyLevel ?? 0,
    });
  }
}
