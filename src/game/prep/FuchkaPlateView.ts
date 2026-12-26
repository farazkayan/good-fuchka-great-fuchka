import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import type { DecorationId } from '../shop/shopTypes';
import {
  PREP_FEEDBACK_CONFIG,
  getMotionDuration,
  getSlotNaturalTransform,
  type ValidPrepTargets,
} from './prepFeedbackLogic';
import { getPlateDishType, type PlateState, type ShellSlotState } from './prepState';
import type { DishType } from './recipes';

export interface FuchkaPlateViewOptions {
  x: number;
  y: number;
  scale?: number;
  depth?: number;
  interactive?: boolean;
  onSlotTap?: (slotIndex: number, worldX: number, worldY: number) => void;
  onSlotDragStart?: (slotIndex: number, pointer: Phaser.Input.Pointer) => void;
  onKatoriTap?: (worldX: number, worldY: number) => void;
  onPlateTap?: (worldX: number, worldY: number) => void;
}

interface SlotOffset {
  readonly x: number;
  readonly y: number;
}

/**
 * 6 radial shell positions around the center terracotta katori bowl for Classic Fuchka.
 */
const SLOT_OFFSETS: readonly SlotOffset[] = [
  { x: 0, y: -80 }, // 0: top
  { x: 94, y: -42 }, // 1: top-right
  { x: 94, y: 34 }, // 2: bottom-right
  { x: 0, y: 72 }, // 3: bottom
  { x: -94, y: 34 }, // 4: bottom-left
  { x: -94, y: -42 }, // 5: top-left
];

/**
 * 6 generous platter positions arranged in two natural rows of 3 inside the shallow oval
 * ceramic Doi Fuchka platter (no center katori bowl).
 * Index mapping preserves BACK_SLOT_INDICES [0, 5, 1] -> FRONT_SLOT_INDICES [4, 2, 3] depth order.
 */
const DOI_SLOT_OFFSETS: readonly SlotOffset[] = [
  { x: 0, y: -38 }, // 0: back-center
  { x: 86, y: -30 }, // 1: back-right
  { x: 82, y: 34 }, // 2: front-right
  { x: 0, y: 40 }, // 3: front-center
  { x: -82, y: 34 }, // 4: front-left
  { x: -86, y: -30 }, // 5: back-left
];

// Render back row -> center katori -> front row for authentic 2.5D overlap
const BACK_SLOT_INDICES = [0, 5, 1] as const;
const FRONT_SLOT_INDICES = [4, 2, 3] as const;
const KATORI_OFFSET_Y = -6;

interface SlotVisuals {
  baseX: number;
  baseY: number;
  container: Phaser.GameObjects.Container;
  guideRing: Phaser.GameObjects.Graphics;
  targetHighlight: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Ellipse;
  shellImage: Phaser.GameObjects.Image;
  onionImage: Phaser.GameObjects.Image;
  cilantroImage: Phaser.GameObjects.Image;
  chiliPrimary: Phaser.GameObjects.Image;
  chiliExtra: Phaser.GameObjects.Image;
  bhajaMasalaSpecks: Phaser.GameObjects.Graphics;
  blackSaltSpecks: Phaser.GameObjects.Graphics;
  eggTopping: Phaser.GameObjects.Graphics;
  mustardOilSheen: Phaser.GameObjects.Graphics;
  nagaChiliSpecks: Phaser.GameObjects.Graphics;
  extraSpicyBadge: Phaser.GameObjects.Container;
  nagaBadge: Phaser.GameObjects.Container;
  hitZone?: Phaser.GameObjects.Zone;
}

/**
 * Reusable layered visual renderer for a PlateState.
 * Renders both Classic Fuchka (round banana-leaf stoneware plate + center terracotta katori)
 * and Doi Fuchka (shallow oval ceramic platter + 2×3 shells + chilled Sweet Doi + chutney ribbons + toppings).
 */
export class FuchkaPlateView extends Phaser.GameObjects.Container {
  private readonly interactiveMode: boolean;
  private readonly plateShadow: Phaser.GameObjects.Ellipse;
  private readonly brassThaliRim: Phaser.GameObjects.Graphics;
  private readonly plateImage: Phaser.GameObjects.Image;
  private readonly platterHighlight: Phaser.GameObjects.Graphics;
  private readonly katoriHighlight: Phaser.GameObjects.Graphics;
  private readonly katoriShadow: Phaser.GameObjects.Ellipse;
  private readonly katoriImage: Phaser.GameObjects.Image;
  private readonly katoriTokSheen: Phaser.GameObjects.Graphics;
  private readonly katoriExtraBrim: Phaser.GameObjects.Graphics;
  private readonly katoriGurVisual: Phaser.GameObjects.Graphics;
  private readonly katoriMintVisual: Phaser.GameObjects.Graphics;
  private readonly katoriLimeVisual: Phaser.GameObjects.Graphics;
  private readonly extraTokBadge: Phaser.GameObjects.Container;
  private readonly tokInfusionBadge: Phaser.GameObjects.Container;
  private readonly tokInfusionBadgeBg: Phaser.GameObjects.Graphics;
  private readonly tokInfusionBadgeText: Phaser.GameObjects.Text;
  private readonly katoriZone?: Phaser.GameObjects.Zone;
  // Task 013: Doi Fuchka platter-wide layered overlays rendered cleanly over filled shells
  private readonly doiCoatLayer: Phaser.GameObjects.Graphics;
  private readonly chutneyRibbonLayer: Phaser.GameObjects.Graphics;
  private readonly platterToppingsLayer: Phaser.GameObjects.Graphics;
  private readonly extraDoiBadge: Phaser.GameObjects.Container;
  private readonly extraChutneyBadge: Phaser.GameObjects.Container;
  private readonly doiSpicyBadge: Phaser.GameObjects.Container;
  private readonly slotVisuals: SlotVisuals[] = [];

  private lastState: PlateState | null = null;
  private activeDishType: DishType = 'classic_fuchka';
  private showEmptyGuides = false;
  private highlightedSlots = new Set<number>();
  private highlightKatori = false;
  private highlightPlatter = false;
  private hoveredSlotIndex: number | null = null;
  private reducedMotion = false;
  private tabletopStyle: DecorationId = 'tabletop_default';

  public constructor(scene: Phaser.Scene, options: FuchkaPlateViewOptions) {
    super(scene, options.x, options.y);
    this.interactiveMode = options.interactive ?? false;

    const baseScale = options.scale ?? 1;
    this.setScale(baseScale);
    this.setDepth(options.depth ?? 28);

    // Grounded soft shadow beneath stoneware plate
    this.plateShadow = scene.add.ellipse(3, 14, 344, 248, COLORS.PLUM_INK, 0.19);
    // Optional gleaming engraved Bengali brass thali rim (visible when tabletop_brass_thali is equipped)
    this.brassThaliRim = scene.add.graphics();
    this.brassThaliRim.fillStyle(0xd9a13b, 1);
    this.brassThaliRim.fillEllipse(0, 2, 362, 268);
    this.brassThaliRim.lineStyle(4, COLORS.PLUM_INK, 1);
    this.brassThaliRim.strokeEllipse(0, 2, 362, 268);
    this.brassThaliRim.lineStyle(2.4, 0xfae19c, 0.9);
    this.brassThaliRim.strokeEllipse(0, 2, 348, 254);
    this.brassThaliRim.setVisible(false);

    this.plateImage = scene.add
      .image(0, 0, ASSET_KEYS.PREP_PLATE_BASE)
      .setScale(0.94);

    this.platterHighlight = scene.add.graphics().setVisible(false);
    this.drawPlatterHighlight(false);

    this.add([
      this.plateShadow,
      this.brassThaliRim,
      this.plateImage,
      this.platterHighlight,
    ]);

    // Optional plate-wide backdrop hit zone (lowest priority inside plate)
    if (this.interactiveMode && options.onPlateTap) {
      const plateHit = scene.add
        .zone(0, 0, 386, 286)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      plateHit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        options.onPlateTap?.(pointer.worldX, pointer.worldY);
      });
      this.add(plateHit);
    }

    // Create all 6 slot visual records first so we can add them in 2.5D depth order
    for (let i = 0; i < SLOT_OFFSETS.length; i += 1) {
      this.slotVisuals.push(this.createSlotVisuals(scene, i, options));
    }

    // Back-row shells render behind center katori
    for (const idx of BACK_SLOT_INDICES) {
      const visual = this.slotVisuals[idx];
      if (visual) {
        this.add(visual.container);
      }
    }

    // Center clay katori bowl + subtle valid-target ring + rich liquid surface details
    this.katoriHighlight = scene.add.graphics().setVisible(false);
    this.drawKatoriHighlight(false);

    this.katoriShadow = scene.add.ellipse(
      2,
      KATORI_OFFSET_Y + 14,
      82,
      54,
      COLORS.PLUM_INK,
      0.22,
    );
    this.katoriImage = scene.add
      .image(0, KATORI_OFFSET_Y, ASSET_KEYS.PREP_KATORI_EMPTY)
      .setScale(0.56);

    // Subtle matte liquid meniscus shimmer when tokLevel >= 1
    this.katoriTokSheen = scene.add.graphics().setVisible(false);
    this.katoriTokSheen.fillStyle(0xb85826, 0.36);
    this.katoriTokSheen.fillEllipse(0, KATORI_OFFSET_Y - 5, 44, 24);
    this.katoriTokSheen.lineStyle(1.8, 0xf6c580, 0.52);
    this.katoriTokSheen.strokeEllipse(-4, KATORI_OFFSET_Y - 7, 26, 12);

    // Rich extra-tangy brimming amber layer + roasted spice flecks visible at tokLevel === 2
    this.katoriExtraBrim = scene.add.graphics().setVisible(false);
    this.katoriExtraBrim.fillStyle(0x9d3c18, 0.56);
    this.katoriExtraBrim.fillEllipse(0, KATORI_OFFSET_Y - 6, 54, 31);
    this.katoriExtraBrim.lineStyle(2.2, 0xffe29e, 0.78);
    this.katoriExtraBrim.strokeEllipse(0, KATORI_OFFSET_Y - 6, 48, 26);
    this.katoriExtraBrim.fillStyle(0x521d0c, 0.85);
    this.katoriExtraBrim.fillCircle(-11, KATORI_OFFSET_Y - 7, 2);
    this.katoriExtraBrim.fillCircle(9, KATORI_OFFSET_Y - 4, 1.8);
    this.katoriExtraBrim.fillCircle(2, KATORI_OFFSET_Y - 11, 1.9);

    // Velvety dark-mahogany Khejur Gur swirl layer when date molasses is infused
    this.katoriGurVisual = scene.add.graphics().setVisible(false);
    this.katoriGurVisual.fillStyle(0x6e2a10, 0.7);
    this.katoriGurVisual.fillEllipse(0, KATORI_OFFSET_Y - 6, 48, 27);
    this.katoriGurVisual.lineStyle(2.2, 0xd98a3c, 0.85);
    this.katoriGurVisual.strokeEllipse(-2, KATORI_OFFSET_Y - 7, 32, 16);
    this.katoriGurVisual.lineStyle(1.6, 0xffe2a8, 0.72);
    this.katoriGurVisual.strokeEllipse(4, KATORI_OFFSET_Y - 4, 18, 9);

    // Emerald floating Pudina Mint leaves steeped on the tok surface
    this.katoriMintVisual = scene.add.graphics().setVisible(false);
    this.katoriMintVisual.fillStyle(0x3a9a5c, 0.96);
    this.katoriMintVisual.fillEllipse(-11, KATORI_OFFSET_Y - 8, 13, 7);
    this.katoriMintVisual.fillEllipse(9, KATORI_OFFSET_Y - 3, 12, 6.5);
    this.katoriMintVisual.fillEllipse(2, KATORI_OFFSET_Y - 12, 11, 6);
    this.katoriMintVisual.lineStyle(1.4, COLORS.PLUM_INK, 0.85);
    this.katoriMintVisual.strokeEllipse(-11, KATORI_OFFSET_Y - 8, 13, 7);
    this.katoriMintVisual.strokeEllipse(9, KATORI_OFFSET_Y - 3, 12, 6.5);
    this.katoriMintVisual.strokeEllipse(2, KATORI_OFFSET_Y - 12, 11, 6);
    this.katoriMintVisual.lineStyle(1.2, 0x9ce3a8, 0.85);
    this.katoriMintVisual.lineBetween(-15, KATORI_OFFSET_Y - 8, -7, KATORI_OFFSET_Y - 8);
    this.katoriMintVisual.lineBetween(5, KATORI_OFFSET_Y - 3, 13, KATORI_OFFSET_Y - 3);

    // Bright green Bengali Lebu Lime wedge perched on the katori rim + zesty mist highlights
    this.katoriLimeVisual = scene.add.graphics().setVisible(false);
    this.katoriLimeVisual.fillStyle(0x5fa132, 1);
    this.katoriLimeVisual.slice(18, KATORI_OFFSET_Y - 15, 13, Phaser.Math.DegToRad(-140), Phaser.Math.DegToRad(35), false);
    this.katoriLimeVisual.fillPath();
    this.katoriLimeVisual.fillStyle(0xb9e85b, 1);
    this.katoriLimeVisual.slice(18, KATORI_OFFSET_Y - 15, 9.5, Phaser.Math.DegToRad(-135), Phaser.Math.DegToRad(30), false);
    this.katoriLimeVisual.fillPath();
    this.katoriLimeVisual.lineStyle(1.8, COLORS.PLUM_INK, 0.95);
    this.katoriLimeVisual.slice(18, KATORI_OFFSET_Y - 15, 13, Phaser.Math.DegToRad(-140), Phaser.Math.DegToRad(35), false);
    this.katoriLimeVisual.strokePath();
    this.katoriLimeVisual.fillStyle(0xdff78d, 0.72);
    this.katoriLimeVisual.fillCircle(-6, KATORI_OFFSET_Y - 8, 2.2);
    this.katoriLimeVisual.fillCircle(4, KATORI_OFFSET_Y - 5, 1.9);

    // Subtle "2×" extra-tangy badge tucked neatly at the katori's lower rim
    this.extraTokBadge = this.createMiniBadge(
      scene,
      0,
      KATORI_OFFSET_Y + 34,
      '2× TOK',
      0xb64a22,
    );
    this.extraTokBadge.setVisible(false);

    // Dynamic tok infusion badge tucked neatly above the katori rim
    this.tokInfusionBadgeBg = scene.add.graphics();
    this.tokInfusionBadgeText = scene.add
      .text(0, 0, '', {
        fontFamily: FONTS.TITLE,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.tokInfusionBadge = scene.add
      .container(0, KATORI_OFFSET_Y - 33, [
        this.tokInfusionBadgeBg,
        this.tokInfusionBadgeText,
      ])
      .setVisible(false);

    this.add([
      this.katoriHighlight,
      this.katoriShadow,
      this.katoriImage,
      this.katoriTokSheen,
      this.katoriExtraBrim,
      this.katoriGurVisual,
      this.katoriMintVisual,
      this.katoriLimeVisual,
      this.extraTokBadge,
      this.tokInfusionBadge,
    ]);

    if (this.interactiveMode) {
      this.katoriZone = scene.add
        .zone(0, KATORI_OFFSET_Y, 92, 80)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      this.katoriZone.on('pointerdown', () => {
        const pos = this.getKatoriWorldPosition();
        options.onKatoriTap?.(pos.x, pos.y);
      });
      this.add(this.katoriZone);
    }

    // Front-row shells render naturally in front of center katori
    for (const idx of FRONT_SLOT_INDICES) {
      const visual = this.slotVisuals[idx];
      if (visual) {
        this.add(visual.container);
      }
    }

    // Doi Fuchka platter-wide layered overlays (rendered above all filled shells)
    this.doiCoatLayer = scene.add.graphics().setVisible(false);
    this.chutneyRibbonLayer = scene.add.graphics().setVisible(false);
    this.platterToppingsLayer = scene.add.graphics().setVisible(false);
    this.extraDoiBadge = this.createMiniBadge(scene, -112, 92, '2× DOI', 0x7c5533).setVisible(false);
    this.extraChutneyBadge = this.createMiniBadge(scene, 98, 92, '2× CHUTNEY', 0x8b3519).setVisible(false);
    this.doiSpicyBadge = this.createMiniBadge(scene, 0, 96, '2× SPICY', 0xc93b2b).setVisible(false);

    this.add([
      this.doiCoatLayer,
      this.chutneyRibbonLayer,
      this.platterToppingsLayer,
      this.extraDoiBadge,
      this.extraChutneyBadge,
      this.doiSpicyBadge,
    ]);

    this.setVisible(false);
    scene.add.existing(this);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setPlateStyle(tabletopDecoration: DecorationId): void {
    this.tabletopStyle = tabletopDecoration;
    this.brassThaliRim.setVisible(
      this.activeDishType === 'classic_fuchka' &&
        tabletopDecoration === 'tabletop_brass_thali',
    );
  }

  public setShowEmptyGuides(show: boolean): void {
    if (this.showEmptyGuides === show) {
      return;
    }
    this.showEmptyGuides = show;
    this.refreshTargetHighlights();
  }

  /**
   * Highlights the slots, katori, and/or Doi platter that can validly accept the currently
   * selected or dragged tool.
   */
  public setValidTargets(
    targets: ValidPrepTargets,
    hoveredSlot: number | null = null,
    hoveringKatori = false,
    hoveringPlatter = false,
  ): void {
    this.highlightedSlots = new Set(targets.validSlotIndices);
    this.highlightKatori = targets.katoriValid;
    this.highlightPlatter = Boolean(targets.platterValid);
    this.hoveredSlotIndex = hoveredSlot;
    this.drawKatoriHighlight(hoveringKatori && targets.katoriValid);
    this.drawPlatterHighlight(hoveringPlatter && Boolean(targets.platterValid));
    this.refreshTargetHighlights();
  }

  /**
   * Gentle non-punishing horizontal shake on a specific slot when an invalid tool is used on it
   * (e.g., scooping filling onto an uncracked shell or garnishing an empty shell).
   */
  public playSlotInvalidNudge(slotIndex: number): void {
    const visual = this.slotVisuals[slotIndex];
    if (!visual) return;
    this.scene.tweens.killTweensOf(visual.container);
    visual.container.setPosition(visual.baseX, visual.baseY).setScale(1);

    if (this.reducedMotion) {
      visual.container.setAlpha(0.72);
      this.scene.tweens.add({
        targets: visual.container,
        alpha: 1,
        duration: 120,
      });
      return;
    }

    this.scene.tweens.add({
      targets: visual.container,
      x: visual.baseX + 5,
      duration: PREP_FEEDBACK_CONFIG.INVALID_NUDGE_MS,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        visual.container.setX(visual.baseX);
      },
    });
  }

  /**
   * Gentle horizontal shake on the center katori when already at maximum 2× tok.
   */
  public playKatoriInvalidNudge(): void {
    this.scene.tweens.killTweensOf(this.katoriImage);
    this.katoriImage.setX(0);
    if (this.reducedMotion) {
      return;
    }
    this.scene.tweens.add({
      targets: this.katoriImage,
      x: 4,
      duration: PREP_FEEDBACK_CONFIG.INVALID_NUDGE_MS,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.katoriImage.setX(0);
      },
    });
  }

  public syncState(plate: PlateState, animateChanges = true): void {
    const prev = this.lastState;
    const plateJustAppeared = plate.hasPlate && (!prev || !prev.hasPlate);
    const dishType = getPlateDishType(plate);
    const isDoiPlatter = dishType === 'doi_fuchka';

    this.applyDishGeometry(dishType);
    this.setVisible(plate.hasPlate);
    if (!plate.hasPlate) {
      this.lastState = plate;
      this.doiCoatLayer.setVisible(false);
      this.chutneyRibbonLayer.setVisible(false);
      this.platterToppingsLayer.setVisible(false);
      this.extraDoiBadge.setVisible(false);
      this.extraChutneyBadge.setVisible(false);
      this.doiSpicyBadge.setVisible(false);
      this.refreshTargetHighlights();
      return;
    }

    if (plateJustAppeared && animateChanges) {
      const targetScale = this.scaleX;
      this.scene.tweens.killTweensOf(this);
      if (this.reducedMotion) {
        this.setAlpha(0.5);
        this.scene.tweens.add({
          targets: this,
          alpha: 1,
          duration: 85,
          ease: 'Quad.easeOut',
        });
      } else {
        this.setScale(targetScale * 0.88);
        this.setAlpha(0.4);
        this.scene.tweens.add({
          targets: this,
          scaleX: targetScale,
          scaleY: targetScale,
          alpha: 1,
          duration: PREP_FEEDBACK_CONFIG.PLATE_PLACE_MS,
          ease: 'Back.easeOut',
        });
      }
    }

    if (isDoiPlatter) {
      // Hide Classic Fuchka center katori bowl entirely on Doi Fuchka platters
      this.katoriHighlight.setVisible(false);
      this.katoriShadow.setVisible(false);
      this.katoriImage.setVisible(false);
      this.katoriTokSheen.setVisible(false);
      this.katoriExtraBrim.setVisible(false);
      this.katoriGurVisual.setVisible(false);
      this.katoriMintVisual.setVisible(false);
      this.katoriLimeVisual.setVisible(false);
      this.extraTokBadge.setVisible(false);
      this.tokInfusionBadge.setVisible(false);

      // Sync all 6 platter shells first
      for (let i = 0; i < this.slotVisuals.length; i += 1) {
        const visual = this.slotVisuals[i];
        const slot = plate.slots[i];
        if (!visual || !slot) {
          continue;
        }
        const prevSlot = prev?.slots[i];
        this.syncSlotVisual(i, visual, slot, prevSlot, animateChanges);
      }

      // Render layered Doi Fuchka sauces & finishing toppings over filled shells
      this.syncDoiPlatterOverlays(plate, prev, animateChanges);
    } else {
      // Hide Doi Fuchka platter overlays
      this.doiCoatLayer.setVisible(false);
      this.chutneyRibbonLayer.setVisible(false);
      this.platterToppingsLayer.setVisible(false);
      this.extraDoiBadge.setVisible(false);
      this.extraChutneyBadge.setVisible(false);
      this.doiSpicyBadge.setVisible(false);

      // Show & sync Classic Fuchka center katori bowl + tok richness
      this.katoriShadow.setVisible(true);
      this.katoriImage.setVisible(true);
      const katoriTexture =
        plate.tokLevel > 0 ? ASSET_KEYS.PREP_KATORI_FULL : ASSET_KEYS.PREP_KATORI_EMPTY;
      if (this.katoriImage.texture.key !== katoriTexture) {
        this.katoriImage.setTexture(katoriTexture);
      }
      this.katoriTokSheen.setVisible(plate.tokLevel === 1);
      this.katoriExtraBrim.setVisible(plate.tokLevel === 2);
      this.extraTokBadge.setVisible(plate.tokLevel === 2);

      const tokAdd = plate.tokAdditions ?? {};
      const prevTokAdd = prev?.tokAdditions ?? {};
      const hasTok = plate.tokLevel >= 1;
      this.katoriGurVisual.setVisible(hasTok && Boolean(tokAdd.hasKhejurGur));
      this.katoriMintVisual.setVisible(hasTok && Boolean(tokAdd.hasMint));
      this.katoriLimeVisual.setVisible(hasTok && Boolean(tokAdd.hasLime));

      const infLabels: string[] = [];
      let badgeFill = 0x5c9638;
      if (hasTok && tokAdd.hasLime) {
        infLabels.push('LEBU');
        badgeFill = 0x5e9b34;
      }
      if (hasTok && tokAdd.hasMint) {
        infLabels.push('PUDINA');
        badgeFill = 0x2f8756;
      }
      if (hasTok && tokAdd.hasKhejurGur) {
        infLabels.push('GUR');
        badgeFill = 0x853b1a;
      }
      if (infLabels.length > 0) {
        const label = infLabels.join('+');
        this.tokInfusionBadgeText.setText(label);
        const bw = Math.max(36, this.tokInfusionBadgeText.width + 10);
        const bh = 16;
        this.tokInfusionBadgeBg.clear();
        this.tokInfusionBadgeBg.fillStyle(badgeFill, 1);
        this.tokInfusionBadgeBg.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 7);
        this.tokInfusionBadgeBg.lineStyle(1.8, COLORS.PLUM_INK, 1);
        this.tokInfusionBadgeBg.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, 7);
        this.tokInfusionBadge.setVisible(true);
      } else {
        this.tokInfusionBadge.setVisible(false);
      }

      const tokInfusionAdded =
        hasTok &&
        ((!prevTokAdd.hasLime && Boolean(tokAdd.hasLime)) ||
          (!prevTokAdd.hasMint && Boolean(tokAdd.hasMint)) ||
          (!prevTokAdd.hasKhejurGur && Boolean(tokAdd.hasKhejurGur)));

      if (animateChanges && prev && (plate.tokLevel > prev.tokLevel || tokInfusionAdded)) {
        this.scene.tweens.killTweensOf(this.katoriImage);
        this.katoriImage.setScale(0.56);
        if (!this.reducedMotion) {
          this.scene.tweens.add({
            targets: this.katoriImage,
            scaleX: 0.63,
            scaleY: 0.51,
            duration: 115,
            yoyo: true,
            ease: 'Back.easeOut',
          });
        }
        if (plate.tokLevel === 2 && plate.tokLevel > prev.tokLevel) {
          this.scene.tweens.killTweensOf(this.extraTokBadge);
          this.extraTokBadge.setScale(this.reducedMotion ? 1 : 0.55);
          if (!this.reducedMotion) {
            this.scene.tweens.add({
              targets: this.extraTokBadge,
              scaleX: 1,
              scaleY: 1,
              duration: 180,
              ease: 'Back.easeOut',
            });
          }
        }
        if (tokInfusionAdded && !this.reducedMotion) {
          this.scene.tweens.killTweensOf(this.tokInfusionBadge);
          this.tokInfusionBadge.setScale(0.55);
          this.scene.tweens.add({
            targets: this.tokInfusionBadge,
            scaleX: 1,
            scaleY: 1,
            duration: 185,
            ease: 'Back.easeOut',
          });
        }
      }

      // Sync all 6 radial slots
      for (let i = 0; i < this.slotVisuals.length; i += 1) {
        const visual = this.slotVisuals[i];
        const slot = plate.slots[i];
        if (!visual || !slot) {
          continue;
        }
        const prevSlot = prev?.slots[i];
        this.syncSlotVisual(i, visual, slot, prevSlot, animateChanges);
      }
    }

    this.lastState = plate;
    this.refreshTargetHighlights();
  }

  private applyDishGeometry(dishType: DishType): void {
    const offsets = dishType === 'doi_fuchka' ? DOI_SLOT_OFFSETS : SLOT_OFFSETS;
    const expectedTexture =
      dishType === 'doi_fuchka'
        ? ASSET_KEYS.PREP_DOI_PLATTER_BASE
        : ASSET_KEYS.PREP_PLATE_BASE;
    const expectedScale = dishType === 'doi_fuchka' ? 0.74 : 0.94;

    if (this.plateImage.texture.key !== expectedTexture) {
      this.plateImage.setTexture(expectedTexture);
    }
    this.plateImage.setScale(expectedScale);

    if (this.activeDishType !== dishType) {
      this.activeDishType = dishType;
      // The doi platter has no tok bowl; its tap zone would swallow taps on the middle shells
      if (this.katoriZone?.input) {
        this.katoriZone.input.enabled = dishType === 'classic_fuchka';
      }
      this.plateShadow.setSize(
        dishType === 'doi_fuchka' ? 392 : 344,
        dishType === 'doi_fuchka' ? 248 : 248,
      );
      this.brassThaliRim.setVisible(
        dishType === 'classic_fuchka' &&
          this.tabletopStyle === 'tabletop_brass_thali',
      );
      for (let i = 0; i < this.slotVisuals.length; i += 1) {
        const visual = this.slotVisuals[i];
        const offset = offsets[i];
        if (!visual || !offset) continue;
        visual.baseX = offset.x;
        visual.baseY = offset.y;
        this.scene.tweens.killTweensOf(visual.container);
        visual.container.setPosition(offset.x, offset.y).setScale(1);
      }
    }
  }

  private syncDoiPlatterOverlays(
    plate: PlateState,
    prev: PlateState | null,
    animateChanges: boolean,
  ): void {
    const doiLevel = plate.doiLevel ?? 0;
    const chutneyLevel = plate.chutneyLevel ?? 0;
    const toppings = plate.platterToppings ?? {};
    const prevDoi = prev?.doiLevel ?? 0;
    const prevChutney = prev?.chutneyLevel ?? 0;
    const prevToppings = prev?.platterToppings ?? {};

    const filledSlots = plate.slots.filter((s) => s.stage === 'filled');

    // 1. Creamy chilled Sweet Doi coating draped naturally over filled shells
    this.doiCoatLayer.clear();
    if (doiLevel >= 1 && filledSlots.length > 0) {
      const g = this.doiCoatLayer;
      const isExtra = doiLevel >= 2;

      // Soft chilled ivory yogurt pool connecting the shells gently in the dish well
      if (filledSlots.length >= 2) {
        g.fillStyle(0xf6ebd3, isExtra ? 0.78 : 0.56);
        g.fillEllipse(0, 6, isExtra ? 236 : 210, isExtra ? 124 : 106);
      }

      for (const slot of filledSlots) {
        const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
        const rx = isExtra ? 66 : 56;
        const ry = isExtra ? 48 : 40;

        // Soft warm shadow rim under thick yogurt drape
        g.fillStyle(0xe3d1b0, 0.78);
        g.fillEllipse(pos.x + 1, pos.y - 3, rx + 4, ry + 3);
        // Velvety chilled Sweet Doi body (leaves golden crispy rim edges peeking!)
        g.fillStyle(0xfffbf0, isExtra ? 0.98 : 0.94);
        g.fillEllipse(pos.x, pos.y - 6, rx, ry);
        // Subtle hand-drawn swirl ridge & highlight
        g.lineStyle(1.7, 0xd8c39f, 0.85);
        g.strokeEllipse(pos.x, pos.y - 6, rx, ry);
        g.fillStyle(0xffffff, 0.85);
        g.fillEllipse(pos.x - 9, pos.y - 14, isExtra ? 19 : 14, isExtra ? 9 : 7);

        if (isExtra) {
          // Generous second spooned peak swirl
          g.fillStyle(0xfffdf8, 0.98);
          g.fillEllipse(pos.x + 4, pos.y - 10, 34, 22);
          g.lineStyle(1.4, 0xd7c09b, 0.75);
          g.strokeEllipse(pos.x + 4, pos.y - 10, 34, 22);
        }
      }
      this.doiCoatLayer.setVisible(true);

      if (animateChanges && doiLevel > prevDoi && !this.reducedMotion) {
        this.scene.tweens.killTweensOf(this.doiCoatLayer);
        this.doiCoatLayer.setAlpha(0.25).setScale(0.92);
        this.scene.tweens.add({
          targets: this.doiCoatLayer,
          alpha: 1,
          scaleX: 1,
          scaleY: 1,
          duration: 210,
          ease: 'Back.easeOut',
        });
      } else {
        this.doiCoatLayer.setAlpha(1).setScale(1);
      }
    } else {
      this.doiCoatLayer.setVisible(false);
    }

    // 2. Thick glossy mahogany-amber Tamarind Chutney zigzag ribbons over Sweet Doi
    this.chutneyRibbonLayer.clear();
    if (chutneyLevel >= 1 && doiLevel >= 1 && filledSlots.length > 0) {
      const g = this.chutneyRibbonLayer;
      const isExtra = chutneyLevel >= 2;

      // Primary rich diagonal ribbons across the platter
      const ribbons: readonly { x1: number; y1: number; x2: number; y2: number }[] = [
        { x1: -102, y1: -44, x2: -62, y2: -12 },
        { x1: -62, y1: -12, x2: -18, y2: -46 },
        { x1: -18, y1: -46, x2: 24, y2: -10 },
        { x1: 24, y1: -10, x2: 74, y2: -44 },
        { x1: 74, y1: -44, x2: 104, y2: -16 },
        { x1: -98, y1: 18, x2: -54, y2: 50 },
        { x1: -54, y1: 50, x2: -8, y2: 18 },
        { x1: -8, y1: 18, x2: 38, y2: 52 },
        { x1: 38, y1: 52, x2: 96, y2: 20 },
      ];

      g.lineStyle(isExtra ? 6.2 : 4.8, 0x6c240d, 0.94);
      for (const seg of ribbons) {
        g.lineBetween(seg.x1, seg.y1, seg.x2, seg.y2);
      }
      g.lineStyle(isExtra ? 2.6 : 2.0, 0xc96228, 0.84);
      for (const seg of ribbons) {
        g.lineBetween(seg.x1, seg.y1 - 1.4, seg.x2, seg.y2 - 1.4);
      }

      // Glossy chutney droplets resting on each filled shell
      for (const slot of filledSlots) {
        const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
        g.fillStyle(0x7a2b12, 0.94);
        g.fillEllipse(pos.x - 10, pos.y - 6, isExtra ? 12 : 9, isExtra ? 7 : 5.5);
        g.fillEllipse(pos.x + 11, pos.y - 3, isExtra ? 11 : 8, isExtra ? 6.5 : 5);
        g.fillStyle(0xe58a42, 0.85);
        g.fillCircle(pos.x - 12, pos.y - 7.5, 1.8);
      }

      if (isExtra) {
        // Second crisscrossing generous chutney sweep for 2× Extra Chutney
        const cross: readonly { x1: number; y1: number; x2: number; y2: number }[] = [
          { x1: -94, y1: -14, x2: -46, y2: -46 },
          { x1: -46, y1: -46, x2: 8, y2: -14 },
          { x1: 8, y1: -14, x2: 56, y2: -46 },
          { x1: -84, y1: 48, x2: -32, y2: 14 },
          { x1: -32, y1: 14, x2: 22, y2: 48 },
          { x1: 22, y1: 48, x2: 82, y2: 18 },
        ];
        g.lineStyle(4.5, 0x5c1d09, 0.92);
        for (const seg of cross) {
          g.lineBetween(seg.x1, seg.y1, seg.x2, seg.y2);
        }
        g.lineStyle(1.8, 0xd87635, 0.82);
        for (const seg of cross) {
          g.lineBetween(seg.x1, seg.y1 - 1, seg.x2, seg.y2 - 1);
        }
      }

      this.chutneyRibbonLayer.setVisible(true);
      if (animateChanges && chutneyLevel > prevChutney && !this.reducedMotion) {
        this.scene.tweens.killTweensOf(this.chutneyRibbonLayer);
        this.chutneyRibbonLayer.setAlpha(0.15).setY(-10);
        this.scene.tweens.add({
          targets: this.chutneyRibbonLayer,
          alpha: 1,
          y: 0,
          duration: 195,
          ease: 'Cubic.easeOut',
        });
      } else {
        this.chutneyRibbonLayer.setAlpha(1).setY(0);
      }
    } else {
      this.chutneyRibbonLayer.setVisible(false);
    }

    // 3. Platter finishing toppings: Crunchy Sev, Crisp Cucumber, Onion, Cilantro, Chili, Spices
    this.platterToppingsLayer.clear();
    const hasAnyTopping =
      Boolean(toppings.hasSev) ||
      Boolean(toppings.hasCucumber) ||
      Boolean(toppings.hasOnion) ||
      Boolean(toppings.hasCilantro) ||
      (toppings.chiliLevel ?? 0) > 0 ||
      Boolean(toppings.hasBhajaMasala) ||
      Boolean(toppings.hasBlackSalt);

    if (hasAnyTopping && doiLevel >= 1 && filledSlots.length > 0) {
      const g = this.platterToppingsLayer;

      // Diced red onion specks
      if (toppings.hasOnion) {
        for (const slot of filledSlots) {
          const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
          g.fillStyle(0xb53f6c, 0.96);
          g.fillRoundedRect(pos.x - 16, pos.y - 13, 6, 4.5, 1.5);
          g.fillRoundedRect(pos.x + 8, pos.y - 2, 5.5, 4.5, 1.5);
          g.fillStyle(0xf2a7c1, 0.96);
          g.fillRoundedRect(pos.x - 4, pos.y + 1, 5.5, 4, 1.5);
          g.lineStyle(0.9, COLORS.PLUM_INK, 0.6);
          g.strokeRoundedRect(pos.x - 16, pos.y - 13, 6, 4.5, 1.5);
        }
      }

      // Crisp diced cucumber cubes with dark emerald peel edges
      if (toppings.hasCucumber) {
        for (const slot of filledSlots) {
          const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
          const cubes = [
            { dx: -14, dy: -2 },
            { dx: 12, dy: -13 },
            { dx: 0, dy: 4 },
          ];
          for (const c of cubes) {
            const cx = pos.x + c.dx;
            const cy = pos.y + c.dy;
            g.fillStyle(0xc6eb96, 0.98);
            g.fillRoundedRect(cx - 4.5, cy - 4, 9, 8, 1.8);
            g.fillStyle(0x2f7539, 0.98);
            g.fillRect(cx - 4.5, cy - 4, 9, 2.4);
            g.lineStyle(1.1, COLORS.PLUM_INK, 0.8);
            g.strokeRoundedRect(cx - 4.5, cy - 4, 9, 8, 1.8);
            g.fillStyle(0xf3ffe0, 0.9);
            g.fillCircle(cx + 1.2, cy + 1, 1.2);
          }
        }
      }

      // Crunchy golden chickpea Sev strands
      if (toppings.hasSev) {
        for (const slot of filledSlots) {
          const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
          const strands: readonly { x1: number; y1: number; x2: number; y2: number }[] = [
            { x1: -18, y1: -12, x2: -4, y2: -6 },
            { x1: -11, y1: -16, x2: 5, y2: -13 },
            { x1: -6, y1: -3, x2: 11, y2: -11 },
            { x1: 2, y1: -15, x2: 18, y2: -6 },
            { x1: -15, y1: -2, x2: 2, y2: 3 },
            { x1: 4, y1: -2, x2: 17, y2: 2 },
          ];
          g.lineStyle(3.2, COLORS.PLUM_INK, 0.52);
          for (const s of strands) {
            g.lineBetween(pos.x + s.x1, pos.y + s.y1, pos.x + s.x2, pos.y + s.y2);
          }
          g.lineStyle(2.1, 0xf2bf3a, 0.98);
          for (const s of strands) {
            g.lineBetween(pos.x + s.x1, pos.y + s.y1, pos.x + s.x2, pos.y + s.y2);
          }
          g.lineStyle(1.1, 0xffe484, 0.9);
          for (const s of strands) {
            g.lineBetween(
              pos.x + s.x1,
              pos.y + s.y1 - 0.8,
              pos.x + s.x2,
              pos.y + s.y2 - 0.8,
            );
          }
        }
      }

      // Fresh cilantro leaves
      if (toppings.hasCilantro) {
        for (const slot of filledSlots) {
          const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
          g.fillStyle(0x429944, 0.96);
          g.fillEllipse(pos.x - 6, pos.y - 15, 9, 5);
          g.fillEllipse(pos.x + 8, pos.y - 9, 8.5, 4.8);
          g.lineStyle(1.1, COLORS.PLUM_INK, 0.78);
          g.strokeEllipse(pos.x - 6, pos.y - 15, 9, 5);
          g.strokeEllipse(pos.x + 8, pos.y - 9, 8.5, 4.8);
        }
      }

      // Green chili slices (1× medium, 2× fiery spicy)
      const chiliLevel = toppings.chiliLevel ?? 0;
      if (chiliLevel >= 1) {
        for (const slot of filledSlots) {
          const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
          g.fillStyle(0x2d8a3c, 0.98);
          g.fillCircle(pos.x + 13, pos.y - 4, 4.0);
          g.fillStyle(0xc8f09c, 0.95);
          g.fillCircle(pos.x + 13, pos.y - 4, 1.8);
          g.lineStyle(1.1, COLORS.PLUM_INK, 0.82);
          g.strokeCircle(pos.x + 13, pos.y - 4, 4.0);

          if (chiliLevel >= 2) {
            g.fillStyle(0xc93b2b, 0.96);
            g.fillCircle(pos.x - 13, pos.y + 2, 4.0);
            g.fillStyle(0xffe19c, 0.95);
            g.fillCircle(pos.x - 13, pos.y + 2, 1.7);
            g.lineStyle(1.1, COLORS.PLUM_INK, 0.85);
            g.strokeCircle(pos.x - 13, pos.y + 2, 4.0);
          }
        }
      }

      // Roasted Bhaja Masala spice dust
      if (toppings.hasBhajaMasala) {
        for (const slot of filledSlots) {
          const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
          g.fillStyle(0xb3611d, 0.95);
          g.fillCircle(pos.x - 8, pos.y - 10, 2.0);
          g.fillCircle(pos.x + 3, pos.y - 14, 1.9);
          g.fillCircle(pos.x + 7, pos.y - 3, 2.0);
          g.fillStyle(0xe5a43b, 0.95);
          g.fillCircle(pos.x - 2, pos.y - 6, 1.7);
        }
      }

      // Rose-pink Bit Lobon salt crystals
      if (toppings.hasBlackSalt) {
        for (const slot of filledSlots) {
          const pos = DOI_SLOT_OFFSETS[slot.index] ?? { x: 0, y: 0 };
          g.fillStyle(0xf4b6c2, 0.98);
          g.fillCircle(pos.x - 10, pos.y - 4, 2.0);
          g.fillCircle(pos.x + 1, pos.y - 12, 2.0);
          g.fillCircle(pos.x + 10, pos.y + 1, 1.8);
        }
      }

      this.platterToppingsLayer.setVisible(true);

      const toppingAdded =
        (!prevToppings.hasSev && Boolean(toppings.hasSev)) ||
        (!prevToppings.hasCucumber && Boolean(toppings.hasCucumber)) ||
        (!prevToppings.hasOnion && Boolean(toppings.hasOnion)) ||
        (!prevToppings.hasCilantro && Boolean(toppings.hasCilantro)) ||
        (prevToppings.chiliLevel ?? 0) < (toppings.chiliLevel ?? 0) ||
        (!prevToppings.hasBhajaMasala && Boolean(toppings.hasBhajaMasala)) ||
        (!prevToppings.hasBlackSalt && Boolean(toppings.hasBlackSalt));

      if (animateChanges && toppingAdded && !this.reducedMotion) {
        this.scene.tweens.killTweensOf(this.platterToppingsLayer);
        this.platterToppingsLayer.setAlpha(0.35).setY(-8);
        this.scene.tweens.add({
          targets: this.platterToppingsLayer,
          alpha: 1,
          y: 0,
          duration: 165,
          ease: 'Cubic.easeOut',
        });
      } else {
        this.platterToppingsLayer.setAlpha(1).setY(0);
      }
    } else {
      this.platterToppingsLayer.setVisible(false);
    }

    // Crisp rim badges for 2× Doi, 2× Chutney, 2× Spicy
    this.extraDoiBadge.setVisible(doiLevel >= 2);
    this.extraChutneyBadge.setVisible(chutneyLevel >= 2);
    this.doiSpicyBadge.setVisible((toppings.chiliLevel ?? 0) >= 2);
  }

  public getSlotWorldPosition(slotIndex: number): { x: number; y: number } {
    const offsets =
      this.activeDishType === 'doi_fuchka' ? DOI_SLOT_OFFSETS : SLOT_OFFSETS;
    const offset = offsets[slotIndex] ?? { x: 0, y: 0 };
    return {
      x: this.x + offset.x * this.scaleX,
      y: this.y + offset.y * this.scaleY,
    };
  }

  public getKatoriWorldPosition(): { x: number; y: number } {
    return {
      x: this.x,
      y: this.y + KATORI_OFFSET_Y * this.scaleY,
    };
  }

  public isOverPlate(worldX: number, worldY: number): boolean {
    const rx = this.activeDishType === 'doi_fuchka' ? 210 : 196;
    const ry = this.activeDishType === 'doi_fuchka' ? 156 : 152;
    const dx = (worldX - this.x) / (rx * this.scaleX);
    const dy = (worldY - this.y) / (ry * this.scaleY);
    return dx * dx + dy * dy <= 1.15;
  }

  public isOverKatori(worldX: number, worldY: number): boolean {
    if (this.activeDishType === 'doi_fuchka') {
      return false;
    }
    const pos = this.getKatoriWorldPosition();
    const dx = worldX - pos.x;
    const dy = worldY - pos.y;
    return Math.hypot(dx, dy) <= 62 * this.scaleX;
  }

  public findNearestSlot(
    worldX: number,
    worldY: number,
    maxDistance = 72,
  ): number | null {
    let closestIndex: number | null = null;
    let closestDist = maxDistance * this.scaleX;

    for (let i = 0; i < SLOT_OFFSETS.length; i += 1) {
      const pos = this.getSlotWorldPosition(i);
      const dist = Math.hypot(worldX - pos.x, worldY - pos.y);
      if (dist <= closestDist) {
        closestDist = dist;
        closestIndex = i;
      }
    }

    return closestIndex;
  }

  private drawKatoriHighlight(activeHover: boolean): void {
    const g = this.katoriHighlight;
    g.clear();
    g.fillStyle(activeHover ? 0xffe49c : 0xfff5d4, activeHover ? 0.34 : 0.2);
    g.fillEllipse(0, KATORI_OFFSET_Y + 2, 92, 68);
    g.lineStyle(
      activeHover ? 3.2 : 2.2,
      activeHover ? 0xc76926 : 0xe5a638,
      activeHover ? 0.95 : 0.8,
    );
    g.strokeEllipse(0, KATORI_OFFSET_Y + 2, 92, 68);
  }

  private drawPlatterHighlight(activeHover: boolean): void {
    const g = this.platterHighlight;
    g.clear();
    g.fillStyle(activeHover ? 0xffe6a3 : 0xfff8e2, activeHover ? 0.24 : 0.12);
    g.fillEllipse(0, 0, 344, 214);
    g.lineStyle(
      activeHover ? 3.6 : 2.4,
      activeHover ? 0x5c943e : 0xd99b38,
      activeHover ? 0.94 : 0.78,
    );
    g.strokeEllipse(0, 0, 344, 214);
  }

  private drawSlotTargetHighlight(
    g: Phaser.GameObjects.Graphics,
    activeHover: boolean,
  ): void {
    g.clear();
    g.fillStyle(activeHover ? 0xffe59b : 0xfff7dc, activeHover ? 0.3 : 0.16);
    g.fillEllipse(0, 2, 72, 58);
    g.lineStyle(
      activeHover ? 3 : 2,
      activeHover ? 0x5c943e : 0xe5a638,
      activeHover ? 0.92 : 0.72,
    );
    g.strokeEllipse(0, 2, 72, 58);
  }

  private refreshTargetHighlights(): void {
    if (!this.interactiveMode || !this.lastState?.hasPlate) {
      this.katoriHighlight.setVisible(false);
      this.platterHighlight.setVisible(false);
      for (const visual of this.slotVisuals) {
        visual.guideRing.setVisible(false);
        visual.targetHighlight.setVisible(false);
      }
      return;
    }

    this.katoriHighlight.setVisible(
      this.activeDishType === 'classic_fuchka' && this.highlightKatori,
    );
    this.platterHighlight.setVisible(
      this.activeDishType === 'doi_fuchka' && this.highlightPlatter,
    );

    for (let i = 0; i < this.slotVisuals.length; i += 1) {
      const visual = this.slotVisuals[i];
      const slot = this.lastState.slots[i];
      if (!visual || !slot) continue;

      const isEmpty = slot.stage === 'empty';
      const isHighlighted = this.highlightedSlots.has(i);
      const isHovered = this.hoveredSlotIndex === i;

      visual.guideRing.setVisible(this.showEmptyGuides && isEmpty);
      if (isHighlighted && !isEmpty) {
        this.drawSlotTargetHighlight(visual.targetHighlight, isHovered);
        visual.targetHighlight.setVisible(true);
      } else if (isHighlighted && isEmpty && isHovered) {
        this.drawSlotTargetHighlight(visual.targetHighlight, true);
        visual.targetHighlight.setVisible(true);
      } else {
        visual.targetHighlight.setVisible(false);
      }
    }
  }

  private createSlotVisuals(
    scene: Phaser.Scene,
    slotIndex: number,
    options: FuchkaPlateViewOptions,
  ): SlotVisuals {
    const offset = SLOT_OFFSETS[slotIndex] ?? { x: 0, y: 0 };
    const natural = getSlotNaturalTransform(slotIndex);
    const container = scene.add.container(offset.x, offset.y);

    // Subtle placement guide ring visible when placing shells
    const guideRing = scene.add.graphics();
    guideRing.lineStyle(2.2, 0xfff8e6, 0.78);
    guideRing.strokeEllipse(0, 2, 64, 52);
    guideRing.fillStyle(0xfff8e6, 0.16);
    guideRing.fillEllipse(0, 2, 62, 50);
    guideRing.setVisible(false);

    // Contextual valid-target ring shown for active/dragged ingredient
    const targetHighlight = scene.add.graphics().setVisible(false);

    const shadow = scene.add.ellipse(2, 12, 66, 46, COLORS.PLUM_INK, 0.24);
    shadow.setVisible(false);

    const shellImage = scene.add
      .image(0, 0, ASSET_KEYS.PREP_SHELL_WHOLE)
      .setScale(0.54)
      .setAngle(natural.shellAngleDeg)
      .setVisible(false);

    const onionImage = scene.add
      .image(-5, -8, ASSET_KEYS.PREP_GARNISH_ONION)
      .setScale(0.34)
      .setAngle(natural.onionAngleDeg)
      .setVisible(false);

    const cilantroImage = scene.add
      .image(1, -13, ASSET_KEYS.PREP_GARNISH_CILANTRO)
      .setScale(0.29)
      .setAngle(natural.cilantroAngleDeg)
      .setVisible(false);

    const chiliPrimary = scene.add
      .image(6, -6, ASSET_KEYS.PREP_GARNISH_CHILI)
      .setScale(0.3)
      .setAngle(natural.chiliAngleDeg)
      .setVisible(false);

    const chiliExtra = scene.add
      .image(-8, -3, ASSET_KEYS.PREP_GARNISH_CHILI)
      .setScale(0.26)
      .setFlipX(true)
      .setAngle(-natural.chiliAngleDeg)
      .setVisible(false);

    const bhajaMasalaSpecks = scene.add.graphics();
    bhajaMasalaSpecks.fillStyle(0xb56622, 0.95);
    bhajaMasalaSpecks.fillCircle(-8, -11, 2.2);
    bhajaMasalaSpecks.fillCircle(2, -14, 2.0);
    bhajaMasalaSpecks.fillCircle(9, -9, 2.2);
    bhajaMasalaSpecks.fillCircle(-3, -5, 1.9);
    bhajaMasalaSpecks.fillStyle(0xe5a43b, 0.95);
    bhajaMasalaSpecks.fillCircle(-5, -13, 1.6);
    bhajaMasalaSpecks.fillCircle(6, -12, 1.8);
    bhajaMasalaSpecks.fillCircle(1, -7, 1.6);
    bhajaMasalaSpecks.setVisible(false);

    const blackSaltSpecks = scene.add.graphics();
    blackSaltSpecks.fillStyle(0xf7c2cb, 0.96);
    blackSaltSpecks.fillCircle(-9, -6, 2.0);
    blackSaltSpecks.fillCircle(0, -15, 2.1);
    blackSaltSpecks.fillCircle(8, -5, 1.9);
    blackSaltSpecks.fillStyle(0xfff1f4, 0.95);
    blackSaltSpecks.fillCircle(-4, -9, 1.5);
    blackSaltSpecks.fillCircle(5, -10, 1.6);
    blackSaltSpecks.setVisible(false);

    // Fluffy grated boiled egg white shreds + sunny golden yolk crumbles
    const eggTopping = scene.add.graphics();
    eggTopping.fillStyle(0xfffdf3, 0.98);
    eggTopping.fillRoundedRect(-12, -13, 8, 3.2, 1.5);
    eggTopping.fillRoundedRect(-3, -17, 9, 3.2, 1.5);
    eggTopping.fillRoundedRect(4, -12, 8, 3.2, 1.5);
    eggTopping.fillRoundedRect(-8, -7, 8, 3.2, 1.5);
    eggTopping.fillRoundedRect(1, -8, 7, 3.0, 1.5);
    eggTopping.lineStyle(0.9, COLORS.PLUM_INK, 0.52);
    eggTopping.strokeRoundedRect(-12, -13, 8, 3.2, 1.5);
    eggTopping.strokeRoundedRect(-3, -17, 9, 3.2, 1.5);
    eggTopping.strokeRoundedRect(4, -12, 8, 3.2, 1.5);
    eggTopping.fillStyle(0xf5bf3b, 0.98);
    eggTopping.fillCircle(-6, -12, 2.7);
    eggTopping.fillCircle(2, -14, 2.9);
    eggTopping.fillCircle(7, -9, 2.4);
    eggTopping.fillCircle(-1, -8, 2.5);
    eggTopping.setVisible(false);

    // Glossy amber raw mustard oil (shorishar tel) drizzle droplets & sheen
    const mustardOilSheen = scene.add.graphics();
    mustardOilSheen.lineStyle(2.2, 0xe89b1e, 0.85);
    mustardOilSheen.strokeEllipse(0, -10, 22, 12);
    mustardOilSheen.fillStyle(0xf2ad24, 0.92);
    mustardOilSheen.fillCircle(-9, -9, 2.4);
    mustardOilSheen.fillCircle(8, -11, 2.3);
    mustardOilSheen.fillCircle(0, -6, 2.5);
    mustardOilSheen.fillStyle(0xfff0a8, 0.92);
    mustardOilSheen.fillCircle(-9.7, -9.8, 0.9);
    mustardOilSheen.fillCircle(7.3, -11.8, 0.9);
    mustardOilSheen.fillCircle(-0.6, -6.8, 0.9);
    mustardOilSheen.setVisible(false);

    // Fiery crimson-orange Sylheti Naga chili flecks
    const nagaChiliSpecks = scene.add.graphics();
    nagaChiliSpecks.fillStyle(0xd92e22, 0.98);
    nagaChiliSpecks.fillEllipse(-7, -11, 6.2, 4.0);
    nagaChiliSpecks.fillEllipse(6, -13, 5.8, 3.8);
    nagaChiliSpecks.fillStyle(0xff6b26, 0.98);
    nagaChiliSpecks.fillEllipse(1, -7, 5.4, 3.5);
    nagaChiliSpecks.lineStyle(1.1, COLORS.PLUM_INK, 0.85);
    nagaChiliSpecks.strokeEllipse(-7, -11, 6.2, 4.0);
    nagaChiliSpecks.strokeEllipse(6, -13, 5.8, 3.8);
    nagaChiliSpecks.setVisible(false);

    const extraSpicyBadge = this.createMiniBadge(scene, 20, -24, '2×', 0xc93b2b);
    extraSpicyBadge.setVisible(false);

    const nagaBadge = this.createMiniBadge(scene, -20, -24, 'NAGA', 0xb8241d);
    nagaBadge.setVisible(false);

    container.add([
      guideRing,
      targetHighlight,
      shadow,
      shellImage,
      mustardOilSheen,
      onionImage,
      chiliPrimary,
      chiliExtra,
      eggTopping,
      cilantroImage,
      bhajaMasalaSpecks,
      blackSaltSpecks,
      nagaChiliSpecks,
      extraSpicyBadge,
      nagaBadge,
    ]);

    let hitZone: Phaser.GameObjects.Zone | undefined;
    if (this.interactiveMode) {
      // Generous touch-friendly target while preventing overlap between neighboring slots
      hitZone = scene.add
        .zone(0, 0, 84, 76)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      let downPointerX = 0;
      let downPointerY = 0;
      let isTrackingDrag = false;
      let dragTriggered = false;

      hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        downPointerX = pointer.worldX;
        downPointerY = pointer.worldY;
        isTrackingDrag = true;
        dragTriggered = false;

        const cleanupListeners = (): void => {
          scene.input.off('pointermove', onMove);
          scene.input.off('pointerup', onUp);
          scene.input.off('pointerupoutside', onCancel);
          scene.input.off('gameout', onCancel);
        };

        const onMove = (movePtr: Phaser.Input.Pointer): void => {
          if (!isTrackingDrag || dragTriggered) return;
          const slot = this.lastState?.slots[slotIndex];
          if (!slot || slot.stage === 'empty') return;
          const dist = Math.hypot(
            movePtr.worldX - downPointerX,
            movePtr.worldY - downPointerY,
          );
          if (dist >= PREP_FEEDBACK_CONFIG.SLOT_DRAG_THRESHOLD_PX) {
            dragTriggered = true;
            isTrackingDrag = false;
            cleanupListeners();
            options.onSlotDragStart?.(slotIndex, movePtr);
          }
        };

        const onUp = (): void => {
          cleanupListeners();
          if (!isTrackingDrag || dragTriggered) {
            isTrackingDrag = false;
            return;
          }
          isTrackingDrag = false;
          const pos = this.getSlotWorldPosition(slotIndex);
          options.onSlotTap?.(slotIndex, pos.x, pos.y);
        };

        const onCancel = (): void => {
          cleanupListeners();
          isTrackingDrag = false;
        };

        scene.input.on('pointermove', onMove);
        scene.input.on('pointerup', onUp);
        scene.input.on('pointerupoutside', onCancel);
        scene.input.on('gameout', onCancel);
      });

      container.add(hitZone);
    }

    return {
      baseX: offset.x,
      baseY: offset.y,
      container,
      guideRing,
      targetHighlight,
      shadow,
      shellImage,
      onionImage,
      cilantroImage,
      chiliPrimary,
      chiliExtra,
      bhajaMasalaSpecks,
      blackSaltSpecks,
      eggTopping,
      mustardOilSheen,
      nagaChiliSpecks,
      extraSpicyBadge,
      nagaBadge,
      hitZone,
    };
  }

  private syncSlotVisual(
    slotIndex: number,
    visual: SlotVisuals,
    slot: ShellSlotState,
    prevSlot: ShellSlotState | undefined,
    animateChanges: boolean,
  ): void {
    const isOccupied = slot.stage !== 'empty';
    visual.shadow.setVisible(isOccupied);
    visual.shellImage.setVisible(isOccupied);

    if (!isOccupied) {
      visual.onionImage.setVisible(false);
      visual.cilantroImage.setVisible(false);
      visual.chiliPrimary.setVisible(false);
      visual.chiliExtra.setVisible(false);
      visual.bhajaMasalaSpecks.setVisible(false);
      visual.blackSaltSpecks.setVisible(false);
      visual.eggTopping.setVisible(false);
      visual.mustardOilSheen.setVisible(false);
      visual.nagaChiliSpecks.setVisible(false);
      visual.extraSpicyBadge.setVisible(false);
      visual.nagaBadge.setVisible(false);
      return;
    }

    const shellTexture =
      slot.stage === 'whole'
        ? ASSET_KEYS.PREP_SHELL_WHOLE
        : slot.stage === 'cracked'
          ? ASSET_KEYS.PREP_SHELL_CRACKED
          : ASSET_KEYS.PREP_SHELL_FILLED;

    if (visual.shellImage.texture.key !== shellTexture) {
      visual.shellImage.setTexture(shellTexture);
    }

    const isFilled = slot.stage === 'filled';
    visual.onionImage.setVisible(isFilled && slot.hasOnion);
    visual.cilantroImage.setVisible(isFilled && slot.hasCilantro);
    visual.chiliPrimary.setVisible(isFilled && slot.chiliLevel >= 1);
    visual.chiliExtra.setVisible(isFilled && slot.chiliLevel >= 2);
    visual.bhajaMasalaSpecks.setVisible(isFilled && Boolean(slot.hasBhajaMasala));
    visual.blackSaltSpecks.setVisible(isFilled && Boolean(slot.hasBlackSalt));
    visual.eggTopping.setVisible(isFilled && Boolean(slot.hasEgg));
    visual.mustardOilSheen.setVisible(isFilled && Boolean(slot.hasMustardOil));
    visual.nagaChiliSpecks.setVisible(isFilled && Boolean(slot.hasNagaChili));
    visual.extraSpicyBadge.setVisible(isFilled && slot.chiliLevel >= 2);
    visual.nagaBadge.setVisible(isFilled && Boolean(slot.hasNagaChili));

    if (!animateChanges || !prevSlot) {
      return;
    }

    const natural = getSlotNaturalTransform(slotIndex);

    // 1. Stage transitions have distinct, culinary-authentic physicality
    if (prevSlot.stage !== slot.stage) {
      this.scene.tweens.killTweensOf(visual.container);
      visual.container.setPosition(visual.baseX, visual.baseY).setScale(1);

      if (this.reducedMotion) {
        visual.container.setAlpha(0.8);
        this.scene.tweens.add({
          targets: visual.container,
          alpha: 1,
          duration: 80,
        });
      } else if (slot.stage === 'whole') {
        // Crispy shell lands from slightly above and settles softly
        visual.container.setY(visual.baseY - 12).setScale(0.84, 1.06);
        this.scene.tweens.add({
          targets: visual.container,
          y: visual.baseY,
          scaleX: 1,
          scaleY: 1,
          duration: PREP_FEEDBACK_CONFIG.SHELL_SETTLE_MS,
          ease: 'Back.easeOut',
        });
      } else if (slot.stage === 'cracked') {
        // Tactile thumb press-dip followed by crisp open settle
        visual.container.setScale(1.09, 0.86);
        this.scene.tweens.add({
          targets: visual.container,
          scaleX: 1,
          scaleY: 1,
          duration: PREP_FEEDBACK_CONFIG.CRACK_SETTLE_MS,
          ease: 'Back.easeOut',
        });
      } else if (slot.stage === 'filled') {
        // Hearty filling scoop weight settle
        visual.container.setScale(1.13, 0.89);
        this.scene.tweens.add({
          targets: visual.container,
          scaleX: 1,
          scaleY: 1,
          duration: 150,
          ease: 'Back.easeOut',
        });
      }
      return;
    }

    // 2. Individual garnish & seasoning drops animate the specific topping layer
    if (!prevSlot.hasOnion && slot.hasOnion) {
      this.animateGarnishDrop(visual.onionImage, -8, 0.34, natural.onionAngleDeg);
    }
    if (!prevSlot.hasCilantro && slot.hasCilantro) {
      this.animateGarnishDrop(
        visual.cilantroImage,
        -13,
        0.29,
        natural.cilantroAngleDeg,
        true,
      );
    }
    if (prevSlot.chiliLevel < slot.chiliLevel) {
      if (slot.chiliLevel === 1) {
        this.animateGarnishDrop(visual.chiliPrimary, -6, 0.3, natural.chiliAngleDeg);
      } else if (slot.chiliLevel === 2) {
        this.animateGarnishDrop(
          visual.chiliExtra,
          -3,
          0.26,
          -natural.chiliAngleDeg,
        );
        if (!this.reducedMotion) {
          this.scene.tweens.killTweensOf(visual.extraSpicyBadge);
          visual.extraSpicyBadge.setScale(0.5);
          this.scene.tweens.add({
            targets: visual.extraSpicyBadge,
            scaleX: 1,
            scaleY: 1,
            duration: 175,
            ease: 'Back.easeOut',
          });
        }
      }
    }
    if (!prevSlot.hasBhajaMasala && Boolean(slot.hasBhajaMasala)) {
      this.animateSpiceSettle(visual.bhajaMasalaSpecks);
    }
    if (!prevSlot.hasBlackSalt && Boolean(slot.hasBlackSalt)) {
      this.animateSpiceSettle(visual.blackSaltSpecks);
    }
    if (!prevSlot.hasEgg && Boolean(slot.hasEgg)) {
      this.animateSpiceSettle(visual.eggTopping);
    }
    if (!prevSlot.hasMustardOil && Boolean(slot.hasMustardOil)) {
      this.animateSpiceSettle(visual.mustardOilSheen);
    }
    if (!prevSlot.hasNagaChili && Boolean(slot.hasNagaChili)) {
      this.animateSpiceSettle(visual.nagaChiliSpecks);
      if (!this.reducedMotion) {
        this.scene.tweens.killTweensOf(visual.nagaBadge);
        visual.nagaBadge.setScale(0.5);
        this.scene.tweens.add({
          targets: visual.nagaBadge,
          scaleX: 1,
          scaleY: 1,
          duration: 175,
          ease: 'Back.easeOut',
        });
      }
    }
  }

  private animateGarnishDrop(
    sprite: Phaser.GameObjects.Image,
    targetY: number,
    targetScale: number,
    targetAngle: number,
    flutter = false,
  ): void {
    this.scene.tweens.killTweensOf(sprite);
    if (this.reducedMotion) {
      sprite.setY(targetY).setScale(targetScale).setAngle(targetAngle).setAlpha(1);
      return;
    }

    sprite
      .setY(targetY - 14)
      .setScale(targetScale * 0.72)
      .setAngle(targetAngle + (flutter ? -16 : 8))
      .setAlpha(0.25);

    this.scene.tweens.add({
      targets: sprite,
      y: targetY,
      scaleX: targetScale,
      scaleY: targetScale,
      angle: targetAngle,
      alpha: 1,
      duration: getMotionDuration(
        PREP_FEEDBACK_CONFIG.GARNISH_DROP_MS,
        this.reducedMotion,
      ),
      ease: flutter ? 'Sine.easeOut' : 'Back.easeOut',
    });
  }

  private animateSpiceSettle(specks: Phaser.GameObjects.Graphics): void {
    this.scene.tweens.killTweensOf(specks);
    if (this.reducedMotion) {
      specks.setAlpha(1).setY(0);
      return;
    }
    specks.setAlpha(0).setY(-8);
    this.scene.tweens.add({
      targets: specks,
      alpha: 1,
      y: 0,
      duration: 165,
      ease: 'Cubic.easeOut',
    });
  }

  private createMiniBadge(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    fillColor: number,
  ): Phaser.GameObjects.Container {
    const text = scene.add
      .text(0, 0, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: '#FFF9EE',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const w = Math.max(24, text.width + 10);
    const h = 17;
    const bg = scene.add.graphics();
    bg.fillStyle(fillColor, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 7);
    bg.lineStyle(1.8, COLORS.PLUM_INK, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 7);

    return scene.add.container(x, y, [bg, text]);
  }
}
