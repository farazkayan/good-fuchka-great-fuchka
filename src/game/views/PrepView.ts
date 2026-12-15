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
  type PrepIngredientDefinition,
  type PrepToolId,
} from '../prep/ingredients';
import {
  applyGarnishToSlot,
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
} from '../prep/prepState';
import { FuchkaPlateView } from '../prep/FuchkaPlateView';
import { OrderTicketCard } from '../prep/OrderTicketCard';
import {
  PrepFeedbackToast,
  playGarnishSprinkleEffect,
  playScoopFillEffect,
  playShellCrackEffect,
  playTokPourEffect,
} from '../prep/prepEffects';
import type { RestaurantState } from '../types';
import type { IngredientExpenseType } from '../day/economy';
import { getActiveShopModifiers } from '../state/restaurantState';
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

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.isHovered = false;
      this.isPressed = false;
      this.setScale(1);
    }
    if (this.hitZone.input) {
      this.hitZone.input.cursor = enabled ? 'pointer' : 'default';
    }
    this.redraw();
  }

  private bindEvents(): void {
    this.hitZone.on('pointerover', () => {
      if (!this.enabled) return;
      this.isHovered = true;
      this.redraw();
      this.tweenScale(1.03);
    });

    this.hitZone.on('pointerout', () => {
      this.isHovered = false;
      this.isPressed = false;
      this.redraw();
      this.tweenScale(1);
    });

    this.hitZone.on('pointerdown', () => {
      if (!this.enabled) return;
      this.isPressed = true;
      this.redraw();
      this.tweenScale(0.96);
    });

    this.hitZone.on('pointerup', () => {
      if (!this.enabled || !this.isPressed) return;
      this.isPressed = false;
      this.redraw();
      this.tweenScale(this.isHovered ? 1.03 : 1);
      this.onClick();
    });
  }

  private tweenScale(target: number): void {
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      scaleX: target,
      scaleY: target,
      duration: 85,
      ease: 'Back.easeOut',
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
      faceFill = this.isPressed ? 0x6ca04d : this.isHovered ? 0x8bc067 : 0x7cb25a;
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
  readonly baseY: number;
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
 * Supports both mouse/touch drag-and-drop AND tap-to-select + tap-to-apply workflows.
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
  private readonly feedbackToast: PrepFeedbackToast;
  private readonly ingredientBins = new Map<PrepToolId, IngredientBinNode>();
  private readonly plateStackContainer: Phaser.GameObjects.Container;
  private readonly trashContainer: Phaser.GameObjects.Container;
  private readonly trashHighlight: Phaser.GameObjects.Graphics;
  private readonly kitchenTerracottaMat: Phaser.GameObjects.Graphics;
  private readonly kitchenForestMat: Phaser.GameObjects.Graphics;
  private readonly kitchenSlateMat: Phaser.GameObjects.Graphics;
  private readonly kitchenBrassTokHalo: Phaser.GameObjects.Graphics;

  private restaurantState: RestaurantState;
  private plateState: PlateState = createEmptyPlateState();
  private activeTool: PrepToolId | null = null;
  private isViewInteractive = false;

  // Active drag state
  private activeDrag: ActiveDragPayload | null = null;
  private dragGhost?: Phaser.GameObjects.Image;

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

    // 3b. Dynamic Kitchen Decorations (Terracotta Craft Mat + Heirloom Brass Tok Halo)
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

    // 4. Upper rail of 6 starter containers + lower-right unlockable spice jars (hidden while locked)
    for (const def of ALL_PREP_INGREDIENTS) {
      const bin = this.createIngredientBin(def);
      this.ingredientBins.set(def.id, bin);
    }

    // 5. Left workspace equipment: Plate Stack + Trash Bin
    this.plateStackContainer = this.createPlateStack();
    const trashParts = this.createTrashBin();
    this.trashContainer = trashParts.container;
    this.trashHighlight = trashParts.highlight;

    // 6. Center dashed assembly mat prompt (shown until serving plate is placed)
    this.emptyMatPrompt = this.createEmptyMatPrompt();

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
        this.cancelActiveDrag();
        this.callbacks.onReturnToCounter();
      },
    );

    this.bindGlobalPointerEvents();
    this.syncPlateUI(false);
    this.syncWithState(initialState);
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

    // Show ONLY unlocked ingredients in the kitchen (locked seasonings stay hidden & unusable)
    const unlockedSet = new Set<string>(state.shopProgress.unlockedIngredients);
    for (const [id, node] of this.ingredientBins.entries()) {
      const visible = !node.def.requiresUnlock || unlockedSet.has(id);
      node.container.setVisible(visible);
      if (!visible && this.activeTool === id) {
        this.activeTool = null;
      }
    }

    this.isViewInteractive =
      state.dayPhase === 'open' &&
      !state.isPaused &&
      !state.isTransitioning &&
      state.activeView === 'prep' &&
      !state.customerPatience.abandoned;
    if (!this.isViewInteractive) {
      this.cancelActiveDrag();
    }

    this.backButton.setEnabled(this.isViewInteractive);
    this.serveButton.setEnabled(
      this.isViewInteractive &&
        state.orderStatus === 'accepted' &&
        canServePlate(this.plateState),
    );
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
    this.updateSelectedBinHighlights();
    this.syncPlateUI(false);
  }

  private createIngredientBin(def: PrepIngredientDefinition): IngredientBinNode {
    const worldX = this.offsetX + def.railX;
    const worldY = def.railY;
    const container = this.scene.add.container(worldX, worldY).setDepth(22);

    // Grounded contact shadow on the cream prep shelf
    const shadow = this.scene.add.ellipse(2, 54, 134, 34, COLORS.PLUM_INK, 0.16);

    // Warm matte active-tool selection frame sized generously for all container widths
    const selectRing = this.scene.add.graphics();
    selectRing.fillStyle(0xffe7a8, 0.45);
    selectRing.fillRoundedRect(-88, -74, 176, 148, 20);
    selectRing.lineStyle(3.2, COLORS.PLUM_INK, 0.9);
    selectRing.strokeRoundedRect(-88, -74, 176, 148, 20);
    selectRing.setVisible(false);

    const image = this.scene.add
      .image(0, -4, def.binTextureKey)
      .setScale(def.binScale);

    // Crisp compact ingredient label pill tucked cleanly along the lower front lip
    const labelText = this.scene.add
      .text(0, 66, def.label, {
        fontFamily: FONTS.UI,
        fontSize: '12.5px',
        fontStyle: '800',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const pillW = Math.max(88, labelText.width + 18);
    const pillH = 22;
    const labelBg = this.scene.add.graphics();
    labelBg.fillStyle(0xfff9ee, 0.96);
    labelBg.fillRoundedRect(-pillW / 2, 66 - pillH / 2, pillW, pillH, 9);
    labelBg.lineStyle(2, COLORS.PLUM_INK, 0.9);
    labelBg.strokeRoundedRect(-pillW / 2, 66 - pillH / 2, pillW, pillH, 9);

    const hitZone = this.scene.add
      .zone(0, 4, 156, 148)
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
        duration: 95,
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: def.binScale,
        scaleY: def.binScale,
        duration: 95,
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isViewInteractive || !container.visible) return;
      const startX = pointer.worldX;
      const startY = pointer.worldY;
      let dragStarted = false;

      const onMove = (movePtr: Phaser.Input.Pointer): void => {
        if (dragStarted) return;
        if (Math.hypot(movePtr.worldX - startX, movePtr.worldY - startY) >= 12) {
          dragStarted = true;
          this.scene.input.off('pointermove', onMove);
          this.scene.input.off('pointerup', onUp);
          this.selectTool(def.id, false);
          this.startDrag({ kind: 'ingredient', toolId: def.id }, movePtr);
        }
      };

      const onUp = (): void => {
        this.scene.input.off('pointermove', onMove);
        this.scene.input.off('pointerup', onUp);
        if (!dragStarted) {
          this.toggleToolSelection(def.id);
        }
      };

      this.scene.input.on('pointermove', onMove);
      this.scene.input.on('pointerup', onUp);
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
      .zone(0, 4, 174, 158)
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
        duration: 95,
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.74,
        scaleY: 0.74,
        duration: 95,
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isViewInteractive) return;
      const startX = pointer.worldX;
      const startY = pointer.worldY;
      let dragStarted = false;

      const onMove = (movePtr: Phaser.Input.Pointer): void => {
        if (dragStarted) return;
        if (Math.hypot(movePtr.worldX - startX, movePtr.worldY - startY) >= 12) {
          dragStarted = true;
          this.scene.input.off('pointermove', onMove);
          this.scene.input.off('pointerup', onUp);
          this.startDrag({ kind: 'plate' }, movePtr);
        }
      };

      const onUp = (): void => {
        this.scene.input.off('pointermove', onMove);
        this.scene.input.off('pointerup', onUp);
        if (!dragStarted) {
          this.handlePlacePlate();
        }
      };

      this.scene.input.on('pointermove', onMove);
      this.scene.input.on('pointerup', onUp);
    });

    return container;
  }

  private createTrashBin(): {
    container: Phaser.GameObjects.Container;
    highlight: Phaser.GameObjects.Graphics;
  } {
    const worldX = this.offsetX + TRASH_BIN_X;
    const worldY = TRASH_BIN_Y;
    const container = this.scene.add.container(worldX, worldY).setDepth(24);

    const shadow = this.scene.add.ellipse(2, 54, 108, 32, COLORS.PLUM_INK, 0.18);

    const highlight = this.scene.add.graphics();
    highlight.fillStyle(0xf2a596, 0.35);
    highlight.fillCircle(0, 0, 70);
    highlight.lineStyle(3, 0xc73e3a, 0.85);
    highlight.strokeCircle(0, 0, 70);
    highlight.setVisible(false);

    const image = this.scene.add
      .image(0, 0, ASSET_KEYS.PREP_TRASH_BIN)
      .setScale(0.66);

    const label = this.createEquipmentTag('Trash', 0, 64);

    const hitZone = this.scene.add
      .zone(0, 4, 128, 134)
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
        duration: 95,
        ease: 'Back.easeOut',
      });
    });

    hitZone.on('pointerout', () => {
      this.scene.tweens.killTweensOf(image);
      this.scene.tweens.add({
        targets: image,
        scaleX: 0.66,
        scaleY: 0.66,
        duration: 95,
        ease: 'Quad.easeOut',
      });
    });

    hitZone.on('pointerdown', () => {
      if (!this.isViewInteractive || this.activeDrag) return;
      this.handleClearPlate();
    });

    return { container, highlight };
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

  private createEmptyMatPrompt(): Phaser.GameObjects.Container {
    const worldX = this.offsetX + PLATE_CENTER_X;
    const worldY = PLATE_CENTER_Y;
    const container = this.scene.add.container(worldX, worldY).setDepth(20);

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
      this.handlePlacePlate();
    });

    container.add([promptText, hitZone]);

    this.scene.tweens.add({
      targets: promptText,
      alpha: { from: 0.85, to: 0.5 },
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    return container;
  }

  private bindGlobalPointerEvents(): void {
    const onMove = (pointer: Phaser.Input.Pointer): void => {
      if (!this.activeDrag || !this.dragGhost) return;
      this.dragGhost.setPosition(pointer.worldX, pointer.worldY);

      if (this.activeDrag.kind === 'shell') {
        const overTrash = this.isOverTrashBin(pointer.worldX, pointer.worldY);
        this.trashHighlight.setVisible(overTrash);
      }
    };

    const onUp = (pointer: Phaser.Input.Pointer): void => {
      if (!this.activeDrag) return;
      const payload = this.activeDrag;
      this.cancelActiveDrag();
      this.handleDragDrop(payload, pointer.worldX, pointer.worldY);
    };

    this.scene.input.on('pointermove', onMove);
    this.scene.input.on('pointerup', onUp);

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.input.off('pointermove', onMove);
      this.scene.input.off('pointerup', onUp);
      this.feedbackToast.clear();
    });
  }

  private startDrag(
    payload: ActiveDragPayload,
    pointer: Phaser.Input.Pointer,
  ): void {
    this.cancelActiveDrag();
    this.activeDrag = payload;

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
      .setScale(scale)
      .setAlpha(0.92)
      .setDepth(90);

    if (payload.kind === 'ingredient' && payload.toolId === 'shells') {
      this.plateView.setShowEmptyGuides(true);
    }
    if (payload.kind === 'shell') {
      this.trashHighlight.setVisible(
        this.isOverTrashBin(pointer.worldX, pointer.worldY),
      );
    }
  }

  private cancelActiveDrag(): void {
    this.activeDrag = null;
    if (this.dragGhost) {
      this.dragGhost.destroy();
      this.dragGhost = undefined;
    }
    this.trashHighlight.setVisible(false);
    this.plateView.setShowEmptyGuides(this.activeTool === 'shells');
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
        this.handlePlacePlate();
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
    this.applyIngredientAtPosition(payload.toolId, worldX, worldY);
  }

  private toggleToolSelection(toolId: PrepToolId): void {
    if (this.activeTool === toolId) {
      this.selectTool(null, true);
    } else {
      this.selectTool(toolId, true);
    }
  }

  private selectTool(toolId: PrepToolId | null, playAudio: boolean): void {
    this.activeTool = toolId;
    if (playAudio) {
      uiSound.playTap();
    }
    this.updateSelectedBinHighlights();
    this.plateView.setShowEmptyGuides(toolId === 'shells');
  }

  private updateSelectedBinHighlights(): void {
    for (const [id, node] of this.ingredientBins.entries()) {
      const isSelected = this.activeTool === id;
      node.selectRing.setVisible(isSelected);
      this.scene.tweens.killTweensOf(node.container);
      this.scene.tweens.add({
        targets: node.container,
        y: isSelected ? node.baseY - 6 : node.baseY,
        duration: 110,
        ease: 'Cubic.easeOut',
      });
    }
  }

  private handlePlacePlate(): void {
    const result = placeServingPlate(this.plateState);
    if (!result.changed) {
      this.showHint('A serving plate is already on the mat!');
      return;
    }
    this.plateState = result.state;
    uiSound.playPlatePlace();
    this.syncPlateUI(true);

    // Subtle lift pop on plate stack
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

  private handleClearPlate(): void {
    if (!this.plateState.hasPlate) {
      this.showHint('Nothing on the mat to discard.');
      return;
    }
    const result = clearPlate(this.plateState);
    if (result.changed) {
      this.plateState = result.state;
      uiSound.playTrashClear();
      this.bounceTrashBin();
      this.syncPlateUI(false);
      if (result.feedback) {
        this.showHint(result.feedback);
      }
    }
  }

  private handleSlotTap(
    slotIndex: number,
    worldX: number,
    worldY: number,
  ): void {
    if (!this.isViewInteractive || !this.plateState.hasPlate) return;

    const slot = this.plateState.slots[slotIndex];
    if (!slot) return;

    // 1. Placing a shell into an empty slot
    if (slot.stage === 'empty') {
      if (this.activeTool === 'shells') {
        this.applyShellPlacement(slotIndex);
      } else {
        this.showHint('Select or drag Fuchka Shells to place a crispy shell here.');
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
        playShellCrackEffect(this.scene, worldX, worldY);
        this.syncPlateUI(true);
      }
      return;
    }

    // 3. Apply the currently selected ingredient tool to this slot
    if (this.activeTool === null) {
      if (slot.stage === 'cracked') {
        this.showHint('Select Aloo & Chola to scoop filling into this cracked shell.');
      } else {
        this.showHint('Select garnishes or drag this shell to the Trash bin.');
      }
      return;
    }

    this.applyToolToSlot(this.activeTool, slotIndex, worldX, worldY);
  }

  private handleKatoriTap(worldX: number, worldY: number): void {
    if (!this.isViewInteractive || !this.plateState.hasPlate) return;

    if (this.activeTool === 'tamarind_tok') {
      this.applyTokPour(worldX, worldY);
      return;
    }

    if (this.plateState.tokLevel === 0) {
      this.showHint('Select or drag Tamarind Tok to pour into the center katori.');
    } else if (this.plateState.tokLevel === 1) {
      this.showHint('Pour Tamarind Tok once more for Extra Tangy (2×).');
    } else {
      this.showHint('Katori is brimming with Extra Tangy tamarind tok!');
    }
  }

  private handlePlateBackdropTap(_worldX: number, _worldY: number): void {
    if (!this.isViewInteractive || !this.plateState.hasPlate) return;

    if (this.activeTool === 'shells') {
      const result = placeShellInNextEmptySlot(this.plateState);
      if (result.changed) {
        this.plateState = result.state;
        this.callbacks.onIngredientUsed?.('shell');
        uiSound.playShellPlace();
        this.syncPlateUI(true);
      } else if (result.feedback) {
        this.showHint(result.feedback);
      }
    } else if (this.activeTool === 'tamarind_tok') {
      const katoriPos = this.plateView.getKatoriWorldPosition();
      this.applyTokPour(katoriPos.x, katoriPos.y);
    }
  }

  private applyIngredientAtPosition(
    toolId: PrepToolId,
    worldX: number,
    worldY: number,
  ): void {
    if (!this.plateState.hasPlate) {
      if (
        Math.hypot(
          worldX - (this.offsetX + PLATE_CENTER_X),
          worldY - PLATE_CENTER_Y,
        ) <= 220
      ) {
        this.showHint('Place a serving plate onto the mat first!');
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

    const snapRadius = getActiveShopModifiers(this.restaurantState).prepSnapRadiusPx;
    const nearestSlot = this.plateView.findNearestSlot(worldX, worldY, snapRadius);

    if (toolId === 'shells') {
      if (
        nearestSlot !== null &&
        this.plateState.slots[nearestSlot]?.stage === 'empty'
      ) {
        this.applyShellPlacement(nearestSlot);
      } else if (this.plateView.isOverPlate(worldX, worldY)) {
        const result = placeShellInNextEmptySlot(this.plateState);
        if (result.changed) {
          this.plateState = result.state;
          this.callbacks.onIngredientUsed?.('shell');
          uiSound.playShellPlace();
          this.syncPlateUI(true);
        } else if (result.feedback) {
          this.showHint(result.feedback);
        }
      }
      return;
    }

    if (nearestSlot !== null) {
      const slotPos = this.plateView.getSlotWorldPosition(nearestSlot);
      this.applyToolToSlot(toolId, nearestSlot, slotPos.x, slotPos.y);
    }
  }

  private applyShellPlacement(slotIndex: number): void {
    const result = placeShellInSlot(this.plateState, slotIndex);
    if (result.changed) {
      this.plateState = result.state;
      this.callbacks.onIngredientUsed?.('shell');
      uiSound.playShellPlace();
      this.syncPlateUI(true);
    } else if (result.feedback) {
      this.showHint(result.feedback);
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
        playScoopFillEffect(this.scene, worldX, worldY);
        this.syncPlateUI(true);
      } else if (result.feedback) {
        this.showHint(result.feedback);
      }
      return;
    }

    if (
      toolId === 'onion' ||
      toolId === 'cilantro' ||
      toolId === 'chili' ||
      toolId === 'bhaja_masala' ||
      toolId === 'black_salt'
    ) {
      const result = applyGarnishToSlot(this.plateState, slotIndex, toolId);
      if (result.changed) {
        this.plateState = result.state;
        this.callbacks.onIngredientUsed?.(toolId);
        uiSound.playGarnishSprinkle();
        playGarnishSprinkleEffect(this.scene, worldX, worldY, toolId);
        this.syncPlateUI(true);
      } else if (result.feedback) {
        this.showHint(result.feedback);
      }
      return;
    }

    if (toolId === 'tamarind_tok') {
      const katoriPos = this.plateView.getKatoriWorldPosition();
      this.applyTokPour(katoriPos.x, katoriPos.y);
    }
  }

  private applyTokPour(worldX: number, worldY: number): void {
    const result = pourTamarindTok(this.plateState);
    if (result.changed) {
      this.plateState = result.state;
      this.callbacks.onIngredientUsed?.('tok_pour');
      uiSound.playTokPour();
      playTokPourEffect(
        this.scene,
        worldX,
        worldY,
        this.plateState.tokLevel === 2,
      );
      this.syncPlateUI(true);
    } else if (result.feedback) {
      this.showHint(result.feedback);
    }
  }

  private handleServeClick(): void {
    if (!this.isViewInteractive) return;
    if (!canServePlate(this.plateState)) {
      this.showHint('Place a plate and prepare at least one fuchka before serving!');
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

  private showHint(message: string): void {
    this.feedbackToast.show(this.offsetX + PLATE_CENTER_X, 608, message);
  }

  private syncPlateUI(animate: boolean): void {
    this.emptyMatPrompt.setVisible(!this.plateState.hasPlate);
    this.plateView.syncState(this.plateState, animate);
    this.plateView.setShowEmptyGuides(
      this.plateState.hasPlate && this.activeTool === 'shells',
    );

    this.serveButton.setEnabled(
      this.isViewInteractive &&
        this.restaurantState.orderStatus === 'accepted' &&
        canServePlate(this.plateState),
    );

    syncDomGameState({
      plateHasPlate: this.plateState.hasPlate,
      plateShells: getPlacedShellCount(this.plateState),
      plateFilled: getFilledShellCount(this.plateState),
      plateTok: this.plateState.tokLevel,
    });
  }
}
