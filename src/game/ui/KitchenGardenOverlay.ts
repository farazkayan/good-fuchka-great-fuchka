import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import { formatTaka } from '../day/economy';
import {
  GARDEN_CROP_BY_ID,
  GARDEN_CROP_CATALOG,
  getNextBedExpansion,
} from '../garden/gardenCatalog';
import {
  getTotalGardenCredits,
  isCropUnlockedInGarden,
  isGardenBedReady,
} from '../garden/gardenManager';
import type { GardenBedState, GardenCropId } from '../garden/gardenTypes';
import type { RestaurantState } from '../types';
import { uiSound } from '../utils/audio';
import {
  applyScreenPinnedScrollFactor,
  createScreenPinnedContainer,
} from '../utils/screenOverlay';
import {
  COURTYARD_BED_SLOTS,
  drawBotanicalPlant,
  drawCourtyardHarvestBasket,
  drawCourtyardSeedStand,
  drawCourtyardWateringCan,
  drawExpansionPlot,
  drawHarvestProduceIcon,
  drawIllustratedSeedPacket,
  drawRaisedGardenBed,
  getBedPlantSpots,
  resolveVisualGrowthStage,
  type CourtyardBedSlot,
} from './gardenArtwork';

export interface KitchenGardenCallbacks {
  readonly onClose: () => void;
  readonly onDismissIntro: () => void;
  readonly onBuySeedPack: (cropId: GardenCropId) => void;
  readonly onPlantCrop: (bedIndex: number, cropId: GardenCropId) => void;
  readonly onHarvestBed: (bedIndex: number) => void;
  readonly onExpandBed: () => void;
}

type ContextualMode =
  | { readonly kind: 'none' }
  | { readonly kind: 'plant_bed'; readonly bedIndex: number }
  | { readonly kind: 'inspect_growing'; readonly bedIndex: number }
  | { readonly kind: 'expand_bed'; readonly bedIndex: number }
  | { readonly kind: 'seed_stand' }
  | { readonly kind: 'harvest_basket' };

const SEED_STAND_POS = { x: 122, y: 542 } as const;
const HARVEST_BASKET_POS = { x: 1146, y: 562 } as const;
const WATERING_CAN_POS = { x: 1052, y: 618 } as const;
const BACK_BTN_POS = { x: 74, y: 668 } as const;

/**
 * Full-screen interactive hand-drawn 2D Bengali restaurant courtyard garden.
 * Replaces the old administrative dashboard modal with a living outdoor space
 * where players interact directly with wooden raised beds, botanical plants,
 * a courtyard seed stand, a woven harvest basket, and physical expansion plots.
 */
export class KitchenGardenOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: KitchenGardenCallbacks;
  private readonly root: Phaser.GameObjects.Container;
  private readonly worldLayer: Phaser.GameObjects.Container;
  private readonly fxLayer: Phaser.GameObjects.Container;
  private readonly hudLayer: Phaser.GameObjects.Container;
  private readonly popoverLayer: Phaser.GameObjects.Container;

  private lastState: RestaurantState | null = null;
  private contextMode: ContextualMode = { kind: 'none' };
  private reducedMotion = false;

  private activeTweens: Phaser.Tweens.Tween[] = [];
  private basketAnchor?: Phaser.GameObjects.Container;
  private pendingBuildBurstBed: number | null = null;
  private pendingPlantPopBed: number | null = null;
  private whisperTimer?: Phaser.Time.TimerEvent;
  private whisperBanner?: Phaser.GameObjects.Container;

  public constructor(
    scene: Phaser.Scene,
    callbacks: KitchenGardenCallbacks,
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.root = createScreenPinnedContainer(scene, 178, false);
    this.worldLayer = scene.add.container(0, 0);
    this.fxLayer = scene.add.container(0, 0);
    this.hudLayer = scene.add.container(0, 0);
    this.popoverLayer = scene.add.container(0, 0);

    // Opaque courtyard floor shield prevents click-through to the restaurant behind it
    const inputFloor = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0xd9e8b8,
        1,
      )
      .setInteractive();

    this.root.add([
      inputFloor,
      this.worldLayer,
      this.fxLayer,
      this.hudLayer,
      this.popoverLayer,
    ]);
    applyScreenPinnedScrollFactor(this.root);
  }

  public isVisible(): boolean {
    return this.root.visible;
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (this.root.visible && this.lastState) {
      this.render();
    }
  }

  public show(state: RestaurantState): void {
    this.lastState = state;
    this.contextMode = { kind: 'none' };
    this.root.setVisible(true);
    this.render();

    uiSound.playGardenEnter();

    if (!this.reducedMotion) {
      this.root.setAlpha(0);
      const fade = this.scene.tweens.add({
        targets: this.root,
        alpha: 1,
        duration: 210,
        ease: 'Quad.easeOut',
      });
      this.activeTweens.push(fade);
    } else {
      this.root.setAlpha(1);
    }
  }

  public sync(state: RestaurantState): void {
    this.lastState = state;
    if (!this.root.visible) {
      return;
    }
    this.render();
  }

  public hide(): void {
    this.stopAllDecorativeTweens();
    this.clearTransientFx();
    this.contextMode = { kind: 'none' };
    this.root.setVisible(false);
    this.root.setAlpha(1);
  }

  public destroy(): void {
    this.stopAllDecorativeTweens();
    this.clearTransientFx();
    this.root.destroy(true);
  }

  private stopAllDecorativeTweens(): void {
    for (const tw of this.activeTweens) {
      if (tw && tw.isPlaying()) {
        tw.stop();
      }
      tw?.remove();
    }
    this.activeTweens = [];
  }

  private clearTransientFx(): void {
    this.whisperTimer?.remove(false);
    this.whisperTimer = undefined;
    this.whisperBanner = undefined;
    this.fxLayer.removeAll(true);
  }

  private setContextMode(next: ContextualMode): void {
    this.contextMode = next;
    this.renderPopovers();
    applyScreenPinnedScrollFactor(this.root);
  }

  private render(): void {
    if (!this.lastState) return;
    this.stopAllDecorativeTweens();
    this.renderWorld();
    this.renderHud();
    this.renderPopovers();
    applyScreenPinnedScrollFactor(this.root);
  }

  // =========================================================================
  // 1. COURTYARD WORLD LAYER (Artwork, 4 Physical Beds, Botanical Plants, Props)
  // =========================================================================

  private renderWorld(): void {
    const state = this.lastState;
    if (!state) return;

    this.stopAllDecorativeTweens();
    this.worldLayer.removeAll(true);
    this.basketAnchor = undefined;

    // 1. Hand-drawn sunlit Bengali courtyard background artwork
    if (this.scene.textures.exists(ASSET_KEYS.GARDEN_COURTYARD_BG)) {
      const bg = this.scene.add
        .image(0, 0, ASSET_KEYS.GARDEN_COURTYARD_BG)
        .setOrigin(0, 0)
        .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
      this.worldLayer.add(bg);
    } else {
      this.renderProceduralCourtyardFallback();
    }

    // 2. Subtle warm morning sunbeam wash across the courtyard
    const sunWash = this.scene.add.graphics();
    sunWash.fillStyle(0xfff4c4, 0.07);
    sunWash.fillTriangle(120, 0, 740, 0, 480, 650);
    sunWash.fillStyle(0xfff4c4, 0.05);
    sunWash.fillTriangle(620, 0, 1140, 0, 980, 650);
    this.worldLayer.add(sunWash);

    // 3. Draw the 4 physical garden bed slots back-to-front (indices 2, 3 then 0, 1)
    for (const idx of [2, 3, 0, 1]) {
      const slot = COURTYARD_BED_SLOTS[idx];
      if (slot) {
        this.renderCourtyardBedSlot(slot, state);
      }
    }

    // 4. Physical Courtyard Props: Seed Stand (left), Watering Can & Woven Harvest Basket (right)
    this.renderSeedStandProp(state);
    this.renderWateringCanProp();
    this.renderHarvestBasketProp(state);

    applyScreenPinnedScrollFactor(this.worldLayer);
  }

  private renderProceduralCourtyardFallback(): void {
    const g = this.scene.add.graphics();
    g.fillStyle(0xd9eff7, 1);
    g.fillRect(0, 0, GAME_WIDTH, 240);
    g.fillStyle(0xd49c5d, 1);
    g.fillRect(0, 220, GAME_WIDTH, 150);
    g.fillStyle(0x98bd58, 1);
    g.fillRect(0, 360, GAME_WIDTH, 286);
    g.fillStyle(0xc88d52, 1);
    g.fillRect(0, 642, GAME_WIDTH, 78);
    g.lineStyle(2.5, COLORS.PLUM_INK, 0.85);
    g.lineBetween(0, 642, GAME_WIDTH, 642);
    this.worldLayer.add(g);
  }

  private renderCourtyardBedSlot(
    slot: CourtyardBedSlot,
    state: RestaurantState,
  ): void {
    const { gardenProgress: garden } = state;
    const isUnlocked = slot.bedIndex < garden.unlockedBedCount;
    const bed = garden.beds[slot.bedIndex];

    const bedContainer = this.scene.add.container(0, 0);
    this.worldLayer.add(bedContainer);

    if (!isUnlocked || !bed) {
      const isNextExpandable = slot.bedIndex === garden.unlockedBedCount;
      const plotG = this.scene.add.graphics();
      drawExpansionPlot(plotG, slot, {
        isNextExpandable,
        highlighted: false,
      });
      bedContainer.add(plotG);

      // Lightweight local hover hint (toggled without destroying/recreating world objects!)
      const nextExp = getNextBedExpansion(garden.unlockedBedCount);
      let hoverTag: Phaser.GameObjects.Container | undefined;
      if (isNextExpandable && nextExp) {
        hoverTag = this.createCourtyardWhisperPill(
          slot.centerX,
          slot.topY - 8,
          `Build Bed · ${formatTaka(nextExp.cost)}`,
          0xfff6db,
          COLORS.PLUM_INK_HEX,
        );
        hoverTag.setVisible(false);
        bedContainer.add(hoverTag);
      }

      const hitW = slot.bottomW;
      const hitH = slot.bottomY - slot.topY + 26;
      const hitZone = this.scene.add
        .zone(slot.centerX, (slot.topY + slot.bottomY) / 2, hitW, hitH)
        .setInteractive({ useHandCursor: true });

      hitZone.on('pointerover', () => {
        plotG.clear();
        drawExpansionPlot(plotG, slot, { isNextExpandable, highlighted: true });
        hoverTag?.setVisible(true);
      });
      hitZone.on('pointerout', () => {
        plotG.clear();
        drawExpansionPlot(plotG, slot, { isNextExpandable, highlighted: false });
        hoverTag?.setVisible(false);
      });
      hitZone.on('pointerdown', (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation();
        uiSound.playTap();
        if (isNextExpandable) {
          this.setContextMode({ kind: 'expand_bed', bedIndex: slot.bedIndex });
        } else {
          this.showCourtyardWhisper(
            slot.centerX,
            slot.topY - 10,
            'Build the 3rd Courtyard Bed first',
          );
        }
      });
      bedContainer.add(hitZone);
      return;
    }

    // Active Physical Raised Wooden Garden Bed
    const stage = resolveVisualGrowthStage(bed);
    const ready = isGardenBedReady(bed);

    const bedG = this.scene.add.graphics();
    drawRaisedGardenBed(bedG, slot, {
      highlighted: false,
      selected: false,
      readyGlow: ready,
    });
    bedContainer.add(bedG);

    // Construction settle bounce if this bed was just built
    if (this.pendingBuildBurstBed === slot.bedIndex) {
      this.pendingBuildBurstBed = null;
      if (!this.reducedMotion) {
        bedContainer.setY(-14);
        const dropTw = this.scene.tweens.add({
          targets: bedContainer,
          y: 0,
          duration: 340,
          ease: 'Bounce.easeOut',
        });
        this.activeTweens.push(dropTw);
      }
      this.playBuildWoodChips(slot);
    }

    // Botanical Plants growing directly out of the loamy soil!
    if (bed.cropId && stage !== 'empty') {
      const spots = getBedPlantSpots(slot);
      const justPlanted = this.pendingPlantPopBed === slot.bedIndex;
      if (justPlanted) {
        this.pendingPlantPopBed = null;
      }

      spots.forEach((spot, idx) => {
        const plantNode = this.scene.add.container(spot.x, spot.y);
        plantNode.setAngle(spot.leanDeg);
        const plantG = this.scene.add.graphics();
        drawBotanicalPlant(plantG, bed.cropId!, stage, spot.scale, spot.variant);
        plantNode.add(plantG);
        bedContainer.add(plantNode);

        if (justPlanted && !this.reducedMotion) {
          plantNode.setScale(0.25);
          const popTw = this.scene.tweens.add({
            targets: plantNode,
            scaleX: 1,
            scaleY: 1,
            duration: 280,
            delay: idx * 35,
            ease: 'Back.easeOut',
          });
          this.activeTweens.push(popTw);
        }

        // Restrained gentle breeze sway (strictly respects Reduced Motion)
        if (!this.reducedMotion && stage !== 'seeded') {
          const swayRange = ready ? 2.4 : 1.4;
          const swayTw = this.scene.tweens.add({
            targets: plantNode,
            angle: spot.leanDeg + (idx % 2 === 0 ? swayRange : -swayRange),
            duration: 2100 + (idx % 3) * 420,
            delay: idx * 180,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
          this.activeTweens.push(swayTw);
        }
      });

      // Gentle sun-mote sparkles rising above mature harvest-ready plants
      if (ready && !this.reducedMotion) {
        for (let m = 0; m < 3; m += 1) {
          const mx = slot.centerX + (m - 1) * 74 * slot.plantScale;
          const my = slot.topY + 12 + (m % 2) * 14;
          const mote = this.scene.add.graphics();
          mote.fillStyle(0xfff4a8, 0.92);
          mote.fillCircle(0, 0, 3.6);
          mote.fillStyle(0xffffff, 0.9);
          mote.fillCircle(-0.8, -0.8, 1.5);
          mote.setPosition(mx, my);
          bedContainer.add(mote);

          const moteTw = this.scene.tweens.add({
            targets: mote,
            y: my - 22,
            alpha: 0.15,
            duration: 1600 + m * 300,
            delay: m * 360,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
          this.activeTweens.push(moteTw);
        }
      }

      // Tasteful contextual floating label above harvest-ready plants
      const crop = GARDEN_CROP_BY_ID[bed.cropId];
      if (ready) {
        const readyPill = this.createCourtyardWhisperPill(
          slot.centerX,
          slot.topY - 6,
          `Harvest ${crop.cropName}`,
          0x488b41,
          '#FFFDF7',
        );
        bedContainer.add(readyPill);
      }
    }

    // Local hover whisper (toggled purely in-place — never destroys hit zones!)
    let hoverHint: Phaser.GameObjects.Container | undefined;
    if (!bed.cropId) {
      hoverHint = this.createCourtyardWhisperPill(
        slot.centerX,
        slot.topY - 6,
        'Tap to Plant',
        0xfff8e6,
        COLORS.PLUM_INK_HEX,
      );
      hoverHint.setVisible(false);
      bedContainer.add(hoverHint);
    } else if (!ready) {
      const crop = GARDEN_CROP_BY_ID[bed.cropId];
      const rem = Math.max(1, bed.growthDays - bed.daysGrown);
      const dayText = rem === 1 ? 'Ready tomorrow' : `${rem} days left`;
      hoverHint = this.createCourtyardWhisperPill(
        slot.centerX,
        slot.topY - 8,
        `${crop.cropName} · ${dayText}`,
        0xfff8e6,
        COLORS.PLUM_INK_HEX,
      );
      hoverHint.setVisible(false);
      bedContainer.add(hoverHint);
    }

    // Generous interactive hit area covering both the raised soil bed AND tall plants above it
    const plantHeadroom = stage === 'mature' ? 38 : stage === 'empty' ? 6 : 22;
    const hitTop = slot.topY - plantHeadroom;
    const hitBottom = slot.bottomY + slot.frontH;
    const hitZone = this.scene.add
      .zone(
        slot.centerX,
        (hitTop + hitBottom) / 2,
        slot.bottomW,
        hitBottom - hitTop,
      )
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerover', () => {
      bedG.clear();
      drawRaisedGardenBed(bedG, slot, {
        highlighted: true,
        selected: false,
        readyGlow: ready,
      });
      hoverHint?.setVisible(true);
    });
    hitZone.on('pointerout', () => {
      bedG.clear();
      drawRaisedGardenBed(bedG, slot, {
        highlighted: false,
        selected: false,
        readyGlow: ready,
      });
      hoverHint?.setVisible(false);
    });
    hitZone.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
      this.handleBedDirectTap(slot, bed);
    });
    bedContainer.add(hitZone);
  }

  private handleBedDirectTap(
    slot: CourtyardBedSlot,
    bed: GardenBedState,
  ): void {
    // 1. Harvest-ready plants: direct physical harvest into the Woven Harvest Basket!
    if (bed.cropId && isGardenBedReady(bed)) {
      const crop = GARDEN_CROP_BY_ID[bed.cropId];
      uiSound.playGardenHarvest();
      this.playHarvestToBasketAnimation(slot, bed.cropId, crop.harvestYield);
      this.contextMode = { kind: 'none' };
      this.callbacks.onHarvestBed(slot.bedIndex);
      return;
    }

    // 2. Empty soil bed: open compact veranda Planting Strip for this bed!
    if (!bed.cropId) {
      uiSound.playTap();
      this.setContextMode(
        this.contextMode.kind === 'plant_bed' &&
          this.contextMode.bedIndex === slot.bedIndex
          ? { kind: 'none' }
          : { kind: 'plant_bed', bedIndex: slot.bedIndex },
      );
      return;
    }

    // 3. Growing crop: subtle tactile rustle + compact contextual wooden tag!
    uiSound.playGardenRustle();
    this.setContextMode(
      this.contextMode.kind === 'inspect_growing' &&
        this.contextMode.bedIndex === slot.bedIndex
        ? { kind: 'none' }
        : { kind: 'inspect_growing', bedIndex: slot.bedIndex },
    );
  }

  private renderSeedStandProp(state: RestaurantState): void {
    const { x, y } = SEED_STAND_POS;
    const standContainer = this.scene.add.container(x, y);

    const g = this.scene.add.graphics();
    drawCourtyardSeedStand(g, 0, 0, false);
    standContainer.add(g);

    const totalSeeds = Object.values(state.gardenProgress.seedInventory).reduce(
      (sum, count) => sum + (count ?? 0),
      0,
    );
    const labelText = totalSeeds > 0 ? `Seeds (${totalSeeds})` : 'Seed Stand';
    const sign = this.createWoodenPropSign(0, 66, labelText);
    standContainer.add(sign);

    const hit = this.scene.add
      .zone(0, 4, 124, 144)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => {
      g.clear();
      drawCourtyardSeedStand(g, 0, 0, true);
      standContainer.setScale(1.03);
    });
    hit.on('pointerout', () => {
      g.clear();
      drawCourtyardSeedStand(g, 0, 0, false);
      standContainer.setScale(1);
    });
    hit.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
      uiSound.playGardenSeedPacket();
      this.setContextMode(
        this.contextMode.kind === 'seed_stand'
          ? { kind: 'none' }
          : { kind: 'seed_stand' },
      );
    });
    standContainer.add(hit);
    this.worldLayer.add(standContainer);
  }

  private renderWateringCanProp(): void {
    const { x, y } = WATERING_CAN_POS;
    const canNode = this.scene.add.container(x, y);
    const g = this.scene.add.graphics();
    drawCourtyardWateringCan(g, 0, 0);
    canNode.add(g);

    const hit = this.scene.add
      .zone(0, 0, 74, 56)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
      uiSound.playGardenRustle();
      if (!this.reducedMotion) {
        const tilt = this.scene.tweens.add({
          targets: canNode,
          angle: -14,
          duration: 160,
          yoyo: true,
          ease: 'Sine.easeInOut',
        });
        this.activeTweens.push(tilt);
      }
      this.showCourtyardWhisper(
        x - 24,
        y - 36,
        'Rain & morning dew keep beds watered naturally!',
      );
    });
    canNode.add(hit);
    this.worldLayer.add(canNode);
  }

  private renderHarvestBasketProp(state: RestaurantState): void {
    const { x, y } = HARVEST_BASKET_POS;
    const basketNode = this.scene.add.container(x, y);

    const g = this.scene.add.graphics();
    drawCourtyardHarvestBasket(
      g,
      0,
      0,
      state.gardenProgress.credits,
      false,
    );
    basketNode.add(g);

    const totalCredits = getTotalGardenCredits(state.gardenProgress);
    const basketLabel =
      totalCredits > 0 ? `Basket · ${totalCredits}` : 'Harvest Basket';
    const sign = this.createWoodenPropSign(0, 48, basketLabel);
    basketNode.add(sign);

    const hit = this.scene.add
      .zone(0, 8, 124, 114)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => {
      g.clear();
      drawCourtyardHarvestBasket(g, 0, 0, state.gardenProgress.credits, true);
      basketNode.setScale(1.04);
    });
    hit.on('pointerout', () => {
      g.clear();
      drawCourtyardHarvestBasket(g, 0, 0, state.gardenProgress.credits, false);
      basketNode.setScale(1);
    });
    hit.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
      uiSound.playTap();
      this.setContextMode(
        this.contextMode.kind === 'harvest_basket'
          ? { kind: 'none' }
          : { kind: 'harvest_basket' },
      );
    });
    basketNode.add(hit);
    this.basketAnchor = basketNode;
    this.worldLayer.add(basketNode);
  }

  // =========================================================================
  // 2. MINIMAL INTEGRATED COURTYARD HUD (Environment Occupies ~90% of Screen)
  // =========================================================================

  private renderHud(): void {
    const state = this.lastState;
    if (!state) return;

    this.hudLayer.removeAll(true);

    // Top-left: Compact warm wooden garden nameplate
    const plateX = 24;
    const plateY = 18;
    const plateW = 246;
    const plateH = 44;
    const plateG = this.scene.add.graphics();
    plateG.fillStyle(0x4d2d22, 0.92);
    plateG.fillRoundedRect(plateX, plateY, plateW, plateH, 13);
    plateG.lineStyle(2.4, 0xf2d7a4, 0.85);
    plateG.strokeRoundedRect(plateX, plateY, plateW, plateH, 13);
    plateG.fillStyle(0x66b850, 1);
    plateG.fillEllipse(plateX + 22, plateY + 20, 12, 7);
    plateG.fillEllipse(plateX + 31, plateY + 18, 12, 7);
    plateG.lineStyle(2, 0x3f8236, 1);
    plateG.lineBetween(plateX + 26, plateY + 30, plateX + 26, plateY + 19);

    const plateTitle = this.scene.add
      .text(
        plateX + 44,
        plateY + 22,
        `Courtyard · Day ${state.dayNumber}`,
        {
          fontFamily: FONTS.TITLE,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#FFF8EC',
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);
    this.hudLayer.add([plateG, plateTitle]);

    // Top-right: Compact Taka wallet plaque
    const walletW = 162;
    const walletH = 44;
    const walletX = GAME_WIDTH - walletW - 24;
    const walletY = 18;
    const walletG = this.scene.add.graphics();
    walletG.fillStyle(0x4d2d22, 0.92);
    walletG.fillRoundedRect(walletX, walletY, walletW, walletH, 13);
    walletG.lineStyle(2.4, 0xf2d7a4, 0.85);
    walletG.strokeRoundedRect(walletX, walletY, walletW, walletH, 13);
    const walletText = this.scene.add
      .text(walletX + walletW / 2, walletY + 22, formatTaka(state.money), {
        fontFamily: FONTS.TITLE,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#FFF8EC',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.hudLayer.add([walletG, walletText]);

    // Optional First-Time Courtyard Welcome Note (quiet parchment strip in upper sky)
    if (!state.gardenProgress.introSeen) {
      const noteW = 684;
      const noteH = 44;
      const noteX = (GAME_WIDTH - noteW) / 2;
      const noteY = 18;
      const noteG = this.scene.add.graphics();
      noteG.fillStyle(0xfff9e8, 0.97);
      noteG.fillRoundedRect(noteX, noteY, noteW, noteH, 12);
      noteG.lineStyle(2.2, COLORS.PLUM_INK, 0.88);
      noteG.strokeRoundedRect(noteX, noteY, noteW, noteH, 12);

      const noteTxt = this.scene.add
        .text(
          noteX + 16,
          noteY + 22,
          'Welcome to your Courtyard! Tap the Seed Stand, plant in soil, and harvest mature crops.',
          {
            fontFamily: FONTS.UI,
            fontSize: '13px',
            fontStyle: 'bold',
            color: COLORS.PLUM_INK_HEX,
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0, 0.5);
      this.hudLayer.add([noteG, noteTxt]);

      const gotIt = this.createCompactButton(
        noteX + noteW - 54,
        noteY + 22,
        84,
        28,
        'Got it',
        0x4c8c42,
        '#FFFDF7',
        true,
        () => {
          uiSound.playTap();
          this.callbacks.onDismissIntro();
        },
        '12.5px',
      );
      this.hudLayer.add(gotIt);
    }

    // Bottom-left Veranda: Crisp Circular Hand-Drawn Back Arrow Button
    this.renderBackArrowButton();

    applyScreenPinnedScrollFactor(this.hudLayer);
  }

  private renderBackArrowButton(): void {
    const { x, y } = BACK_BTN_POS;
    const btn = this.scene.add.container(x, y);
    const g = this.scene.add.graphics();

    const drawBtn = (hovered: boolean) => {
      g.clear();
      g.fillStyle(0x2a1412, 0.3);
      g.fillCircle(0, 4, 30);
      g.fillStyle(hovered ? 0xfffdf6 : 0xfbf2de, 1);
      g.fillCircle(0, 0, 29);
      g.lineStyle(3, COLORS.PLUM_INK, 0.96);
      g.strokeCircle(0, 0, 29);
      g.fillStyle(0x3a6778, 1);
      g.fillTriangle(-15, 0, -2, -11, -2, 11);
      g.fillRoundedRect(-4, -5, 19, 10, 3);
    };

    drawBtn(false);
    btn.add(g);

    const hit = this.scene.add
      .zone(0, 0, 68, 68)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => {
      drawBtn(true);
      btn.setScale(1.06);
    });
    hit.on('pointerout', () => {
      drawBtn(false);
      btn.setScale(1);
    });
    hit.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
      uiSound.playTap();
      this.callbacks.onClose();
    });
    btn.add(hit);
    this.hudLayer.add(btn);
  }

  // =========================================================================
  // 3. CONTEXTUAL POPOVERS (Only Shown When Relevant — Clean Click-Outside!)
  // =========================================================================

  private renderPopovers(): void {
    const state = this.lastState;
    if (!state) return;

    this.popoverLayer.removeAll(true);

    if (this.contextMode.kind === 'none') {
      return;
    }

    // Dedicated click-outside dismissal veil ONLY while a contextual popover is open
    const dismissVeil = this.scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x261410,
        this.contextMode.kind === 'seed_stand' ? 0.2 : 0.001,
      )
      .setInteractive();
    dismissVeil.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
      this.setContextMode({ kind: 'none' });
    });
    this.popoverLayer.add(dismissVeil);

    switch (this.contextMode.kind) {
      case 'plant_bed':
        this.renderPlantSeedStrip(this.contextMode.bedIndex, state);
        break;
      case 'inspect_growing':
        this.renderGrowingBedTag(this.contextMode.bedIndex, state);
        break;
      case 'expand_bed':
        this.renderExpandBedPopover(this.contextMode.bedIndex, state);
        break;
      case 'seed_stand':
        this.renderSeedStandPopover(state);
        break;
      case 'harvest_basket':
        this.renderHarvestBasketPopover(state);
        break;
    }

    applyScreenPinnedScrollFactor(this.popoverLayer);
  }

  /**
   * Compact veranda-anchored seed selection strip when tapping an empty soil bed.
   * Never covers the courtyard beds; lets the player plant owned seeds or quickly grab a pack.
   */
  private renderPlantSeedStrip(bedIndex: number, state: RestaurantState): void {
    const bed = state.gardenProgress.beds[bedIndex];
    if (!bed || bed.cropId) {
      this.contextMode = { kind: 'none' };
      this.popoverLayer.removeAll(true);
      return;
    }

    const unlockedCrops = GARDEN_CROP_CATALOG.filter((crop) =>
      isCropUnlockedInGarden(crop.id, state.shopProgress.unlockedIngredients),
    );
    const cardW = 152;
    const gap = 10;
    const contentW =
      unlockedCrops.length * cardW + Math.max(0, unlockedCrops.length - 1) * gap;
    const stripW = Math.max(510, Math.min(960, contentW + 40));
    const stripH = 122;
    const stripX = Math.round((GAME_WIDTH - stripW) / 2);
    const stripY = GAME_HEIGHT - stripH - 14;

    const panel = this.scene.add.container(0, 0);
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x2a1412, 0.28);
    bg.fillRoundedRect(stripX + 3, stripY + 5, stripW, stripH, 16);
    bg.fillStyle(0xfff9ea, 0.98);
    bg.fillRoundedRect(stripX, stripY, stripW, stripH, 16);
    bg.lineStyle(2.6, COLORS.PLUM_INK, 0.94);
    bg.strokeRoundedRect(stripX, stripY, stripW, stripH, 16);
    panel.add(bg);

    const shield = this.scene.add
      .zone(stripX + stripW / 2, stripY + stripH / 2, stripW, stripH)
      .setInteractive();
    shield.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
    });
    panel.add(shield);

    const title = this.scene.add
      .text(
        stripX + 18,
        stripY + 18,
        `Plant in Bed ${bedIndex + 1} — choose a seed packet`,
        {
          fontFamily: FONTS.TITLE,
          fontSize: '14px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);
    panel.add(title);

    const closeBtn = this.createCompactButton(
      stripX + stripW - 24,
      stripY + 18,
      26,
      24,
      '✕',
      0xd9c7ad,
      COLORS.PLUM_INK_HEX,
      true,
      () => {
        uiSound.playTap();
        this.setContextMode({ kind: 'none' });
      },
      '12px',
    );
    panel.add(closeBtn);

    const startX = stripX + Math.round((stripW - contentW) / 2);
    const rowY = stripY + 34;

    unlockedCrops.forEach((crop, idx) => {
      const cx = startX + idx * (cardW + gap);
      const pouch = state.gardenProgress.seedInventory[crop.id] ?? 0;
      const canAfford = state.money >= crop.seedPackPrice;

      const cardG = this.scene.add.graphics();
      cardG.fillStyle(pouch > 0 ? 0xf2faea : 0xf6efe0, 1);
      cardG.fillRoundedRect(cx, rowY, cardW, 76, 11);
      cardG.lineStyle(
        1.8,
        pouch > 0 ? 0x4b8e43 : COLORS.PLUM_INK,
        pouch > 0 ? 0.9 : 0.45,
      );
      cardG.strokeRoundedRect(cx, rowY, cardW, 76, 11);
      drawIllustratedSeedPacket(cardG, cx + 26, rowY + 38, crop.id, true, 0.72);
      panel.add(cardG);

      const nameTxt = this.scene.add
        .text(cx + 49, rowY + 16, crop.cropName.replace('Fresh ', ''), {
          fontFamily: FONTS.TITLE,
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const metaTxt = this.scene.add
        .text(
          cx + 49,
          rowY + 33,
          pouch > 0
            ? `${pouch} in pouch · ${crop.growthDays}d`
            : `${crop.growthDays}d · +${crop.harvestYield} free`,
          {
            fontFamily: FONTS.UI,
            fontSize: '10.5px',
            fontStyle: 'bold',
            color: pouch > 0 ? '#3B7534' : '#7A5B47',
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0, 0.5);
      panel.add([nameTxt, metaTxt]);

      if (pouch > 0) {
        const plantBtn = this.createCompactButton(
          cx + 98,
          rowY + 56,
          90,
          26,
          'Plant',
          0x4a8e42,
          '#FFFDF7',
          true,
          () => {
            uiSound.playGardenPlant();
            this.pendingPlantPopBed = bedIndex;
            this.contextMode = { kind: 'none' };
            this.callbacks.onPlantCrop(bedIndex, crop.id);
          },
          '12px',
        );
        panel.add(plantBtn);
      } else {
        const buyBtn = this.createCompactButton(
          cx + 98,
          rowY + 56,
          94,
          26,
          `Buy · ${formatTaka(crop.seedPackPrice)}`,
          canAfford ? 0xd98a32 : 0xc5b8a4,
          canAfford ? '#FFFDF7' : '#6A5648',
          canAfford,
          () => {
            uiSound.playGardenSeedPacket();
            this.callbacks.onBuySeedPack(crop.id);
          },
          '11px',
        );
        panel.add(buyBtn);
      }
    });

    this.popoverLayer.add(panel);
  }

  /**
   * Compact contextual wooden garden tag floating near a selected growing bed.
   */
  private renderGrowingBedTag(bedIndex: number, state: RestaurantState): void {
    const bed = state.gardenProgress.beds[bedIndex];
    const slot = COURTYARD_BED_SLOTS[bedIndex];
    if (!bed || !bed.cropId || !slot) {
      this.contextMode = { kind: 'none' };
      this.popoverLayer.removeAll(true);
      return;
    }

    const crop = GARDEN_CROP_BY_ID[bed.cropId];
    const remaining = Math.max(1, bed.growthDays - bed.daysGrown);
    const readyDay = state.dayNumber + remaining;
    const tagW = 278;
    const tagH = 82;
    const tx = Math.max(
      24,
      Math.min(GAME_WIDTH - tagW - 24, Math.round(slot.centerX - tagW / 2)),
    );
    const ty = Math.max(76, slot.topY - tagH - 14);

    const g = this.scene.add.graphics();
    g.fillStyle(0x2a1412, 0.24);
    g.fillRoundedRect(tx + 3, ty + 4, tagW, tagH, 13);
    g.fillStyle(0xfff9ea, 0.98);
    g.fillRoundedRect(tx, ty, tagW, tagH, 13);
    g.lineStyle(2.4, COLORS.PLUM_INK, 0.92);
    g.strokeRoundedRect(tx, ty, tagW, tagH, 13);

    const barW = tagW - 32;
    const ratio = Math.max(
      0.12,
      Math.min(1, bed.daysGrown / Math.max(1, bed.growthDays)),
    );
    g.fillStyle(0xe5d9c3, 1);
    g.fillRoundedRect(tx + 16, ty + 54, barW, 10, 5);
    g.fillStyle(0x5da149, 1);
    g.fillRoundedRect(tx + 16, ty + 54, Math.round(barW * ratio), 10, 5);
    g.lineStyle(1.4, COLORS.PLUM_INK, 0.55);
    g.strokeRoundedRect(tx + 16, ty + 54, barW, 10, 5);

    const title = this.scene.add
      .text(tx + 16, ty + 20, `${crop.cropName} (${crop.banglaAccent})`, {
        fontFamily: FONTS.TITLE,
        fontSize: '14.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const detail = this.scene.add
      .text(
        tx + 16,
        ty + 39,
        remaining === 1
          ? `Day ${bed.daysGrown}/${bed.growthDays} · Ready tomorrow (Day ${readyDay})`
          : `Day ${bed.daysGrown}/${bed.growthDays} · ${remaining} days until harvest (+${crop.harvestYield})`,
        {
          fontFamily: FONTS.UI,
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#5C4434',
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);

    this.popoverLayer.add([g, title, detail]);
  }

  /**
   * Compact contextual wooden builder popover anchored above an unbuilt courtyard expansion patch.
   */
  private renderExpandBedPopover(
    bedIndex: number,
    state: RestaurantState,
  ): void {
    const slot = COURTYARD_BED_SLOTS[bedIndex];
    const nextExp = getNextBedExpansion(state.gardenProgress.unlockedBedCount);
    if (!slot || !nextExp) {
      this.contextMode = { kind: 'none' };
      this.popoverLayer.removeAll(true);
      return;
    }

    const canAfford = state.money >= nextExp.cost;
    const popW = 296;
    const popH = 116;
    const px = Math.max(
      24,
      Math.min(GAME_WIDTH - popW - 24, Math.round(slot.centerX - popW / 2)),
    );
    const py = Math.max(76, slot.topY - popH - 14);

    const panel = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();
    g.fillStyle(0x2a1412, 0.28);
    g.fillRoundedRect(px + 3, py + 5, popW, popH, 14);
    g.fillStyle(0xfff9ea, 0.98);
    g.fillRoundedRect(px, py, popW, popH, 14);
    g.lineStyle(2.6, COLORS.PLUM_INK, 0.94);
    g.strokeRoundedRect(px, py, popW, popH, 14);
    panel.add(g);

    const shield = this.scene.add
      .zone(px + popW / 2, py + popH / 2, popW, popH)
      .setInteractive();
    shield.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
    });
    panel.add(shield);

    const title = this.scene.add
      .text(px + 16, py + 22, nextExp.title, {
        fontFamily: FONTS.TITLE,
        fontSize: '15.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const desc = this.scene.add
      .text(px + 16, py + 48, nextExp.description, {
        fontFamily: FONTS.UI,
        fontSize: '11.5px',
        color: '#5C4434',
        wordWrap: { width: popW - 32 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);
    panel.add([title, desc]);

    const buildBtn = this.createCompactButton(
      px + popW / 2 - 42,
      py + 89,
      158,
      32,
      canAfford
        ? `Build · ${formatTaka(nextExp.cost)}`
        : `Need ${formatTaka(nextExp.cost)}`,
      canAfford ? 0xd98a32 : 0xc5b8a4,
      canAfford ? '#FFFDF7' : '#6A5648',
      canAfford,
      () => {
        uiSound.playGardenBuildBed();
        this.pendingBuildBurstBed = bedIndex;
        this.contextMode = { kind: 'none' };
        this.callbacks.onExpandBed();
      },
      '13px',
    );
    const cancelBtn = this.createCompactButton(
      px + popW - 50,
      py + 89,
      74,
      32,
      'Later',
      0xe7dbc6,
      COLORS.PLUM_INK_HEX,
      true,
      () => {
        uiSound.playTap();
        this.setContextMode({ kind: 'none' });
      },
      '12.5px',
    );
    panel.add([buildBtn, cancelBtn]);
    this.popoverLayer.add(panel);
  }

  /**
   * Compact wooden Seed Stand popover displaying illustrated seed packets,
   * Taka prices, pack sizes, pouch counts, and subtle locked states for shop-gated crops.
   */
  private renderSeedStandPopover(state: RestaurantState): void {
    const popW = 636;
    const popH = 382;
    const px = 196;
    const py = 128;

    const panel = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();
    g.fillStyle(0x2a1412, 0.3);
    g.fillRoundedRect(px + 4, py + 6, popW, popH, 18);
    g.fillStyle(0xfff9ea, 0.98);
    g.fillRoundedRect(px, py, popW, popH, 18);
    g.fillStyle(0x4b7f48, 1);
    g.fillRoundedRect(px, py, popW, 50, { tl: 18, tr: 18, bl: 0, br: 0 });
    g.lineStyle(2.8, COLORS.PLUM_INK, 0.95);
    g.strokeRoundedRect(px, py, popW, popH, 18);
    panel.add(g);

    const shield = this.scene.add
      .zone(px + popW / 2, py + popH / 2, popW, popH)
      .setInteractive();
    shield.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
    });
    panel.add(shield);

    const title = this.scene.add
      .text(px + 20, py + 25, 'Courtyard Seed Stand', {
        fontFamily: FONTS.TITLE,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const sub = this.scene.add
      .text(px + 232, py + 26, '2 seeds per packet · grow by business day', {
        fontFamily: FONTS.UI,
        fontSize: '12px',
        color: '#E5F5DD',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);
    panel.add([title, sub]);

    const closeBtn = this.createCompactButton(
      px + popW - 28,
      py + 25,
      30,
      28,
      '✕',
      0xc75c50,
      '#FFFDF7',
      true,
      () => {
        uiSound.playTap();
        this.setContextMode({ kind: 'none' });
      },
      '13px',
    );
    panel.add(closeBtn);

    const cols = 3;
    const cellW = 192;
    const cellH = 142;
    const gapX = 12;
    const gapY = 12;
    const gridX = px + 18;
    const gridY = py + 64;

    GARDEN_CROP_CATALOG.forEach((crop, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = gridX + col * (cellW + gapX);
      const cy = gridY + row * (cellH + gapY);

      const unlocked = isCropUnlockedInGarden(
        crop.id,
        state.shopProgress.unlockedIngredients,
      );
      const pouch = state.gardenProgress.seedInventory[crop.id] ?? 0;
      const canAfford = state.money >= crop.seedPackPrice;

      const cellG = this.scene.add.graphics();
      cellG.fillStyle(unlocked ? 0xfcf5e3 : 0xefe9dd, 1);
      cellG.fillRoundedRect(cx, cy, cellW, cellH, 12);
      cellG.lineStyle(1.8, COLORS.PLUM_INK, unlocked ? 0.55 : 0.25);
      cellG.strokeRoundedRect(cx, cy, cellW, cellH, 12);
      drawIllustratedSeedPacket(
        cellG,
        cx + 34,
        cy + 44,
        crop.id,
        unlocked,
        0.92,
      );
      panel.add(cellG);

      const nameTxt = this.scene.add
        .text(cx + 66, cy + 20, crop.cropName, {
          fontFamily: FONTS.TITLE,
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: unlocked ? COLORS.PLUM_INK_HEX : '#7E7267',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const growthTxt = this.scene.add
        .text(
          cx + 66,
          cy + 40,
          `${crop.growthDays}d grow · +${crop.harvestYield} free`,
          {
            fontFamily: FONTS.UI,
            fontSize: '11px',
            fontStyle: 'bold',
            color: unlocked ? '#3E7A37' : '#8F8478',
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0, 0.5);
      panel.add([nameTxt, growthTxt]);

      if (unlocked) {
        const pouchTxt = this.scene.add
          .text(cx + 66, cy + 59, `In pouch: ${pouch}`, {
            fontFamily: FONTS.UI,
            fontSize: '11.5px',
            fontStyle: 'bold',
            color: '#6A4E3B',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0, 0.5);
        panel.add(pouchTxt);

        const buyBtn = this.createCompactButton(
          cx + cellW / 2,
          cy + 112,
          cellW - 24,
          34,
          `Buy ${crop.seedsPerPack} · ${formatTaka(crop.seedPackPrice)}`,
          canAfford ? 0xd98a32 : 0xc5b8a4,
          canAfford ? '#FFFDF7' : '#6A5648',
          canAfford,
          () => {
            uiSound.playGardenSeedPacket();
            this.callbacks.onBuySeedPack(crop.id);
          },
          '12.5px',
        );
        panel.add(buyBtn);
      } else {
        const lockNote = this.scene.add
          .text(
            cx + cellW / 2,
            cy + 106,
            'Unlock in After-Hours\nIngredient Shop first',
            {
              fontFamily: FONTS.UI,
              fontSize: '11px',
              color: '#827569',
              align: 'center',
              resolution: TEXT_RESOLUTION,
            },
          )
          .setOrigin(0.5);
        panel.add(lockNote);
      }
    });

    this.popoverLayer.add(panel);
  }

  /**
   * Compact Harvest Basket inspection note replacing the old database-style
   * "FREE KITCHEN POOL" counter bar with clean, natural unboxed rows.
   */
  private renderHarvestBasketPopover(state: RestaurantState): void {
    const popW = 356;
    const unlockedCrops = GARDEN_CROP_CATALOG.filter((crop) =>
      isCropUnlockedInGarden(crop.id, state.shopProgress.unlockedIngredients),
    );
    const popH = 126 + unlockedCrops.length * 32;
    const px = GAME_WIDTH - popW - 44;
    const py = Math.max(82, HARVEST_BASKET_POS.y - popH - 22);

    const panel = this.scene.add.container(0, 0);
    const g = this.scene.add.graphics();
    g.fillStyle(0x2a1412, 0.28);
    g.fillRoundedRect(px + 3, py + 5, popW, popH, 16);
    g.fillStyle(0xfff9ea, 0.98);
    g.fillRoundedRect(px, py, popW, popH, 16);
    g.lineStyle(2.6, COLORS.PLUM_INK, 0.94);
    g.strokeRoundedRect(px, py, popW, popH, 16);
    panel.add(g);

    const shield = this.scene.add
      .zone(px + popW / 2, py + popH / 2, popW, popH)
      .setInteractive();
    shield.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      event: Phaser.Types.Input.EventData,
    ) => {
      event.stopPropagation();
    });
    panel.add(shield);

    const title = this.scene.add
      .text(px + 18, py + 24, 'Harvest Basket', {
        fontFamily: FONTS.TITLE,
        fontSize: '16.5px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    const closeBtn = this.createCompactButton(
      px + popW - 26,
      py + 24,
      26,
      24,
      '✕',
      0xe7dbc6,
      COLORS.PLUM_INK_HEX,
      true,
      () => {
        uiSound.playTap();
        this.setContextMode({ kind: 'none' });
      },
      '12px',
    );
    panel.add([title, closeBtn]);

    const divG = this.scene.add.graphics();
    divG.lineStyle(1.2, COLORS.PLUM_INK, 0.16);
    divG.lineBetween(px + 16, py + 44, px + popW - 16, py + 44);
    panel.add(divG);

    unlockedCrops.forEach((crop, idx) => {
      const ry = py + 64 + idx * 32;
      const qty = state.gardenProgress.credits[crop.id] ?? 0;

      const dotG = this.scene.add.graphics();
      dotG.fillStyle(crop.leafColor, 1);
      dotG.fillCircle(px + 24, ry, 5.5);
      dotG.lineStyle(1.2, COLORS.PLUM_INK, 0.7);
      dotG.strokeCircle(px + 24, ry, 5.5);

      const name = this.scene.add
        .text(px + 38, ry, `${crop.cropName}`, {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: COLORS.PLUM_INK_HEX,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0, 0.5);

      const count = this.scene.add
        .text(
          px + popW - 18,
          ry,
          qty > 0 ? `${qty} free portions` : 'None harvested',
          {
            fontFamily: FONTS.UI,
            fontSize: '12.5px',
            fontStyle: qty > 0 ? 'bold' : 'normal',
            color: qty > 0 ? '#327530' : '#8A7868',
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(1, 0.5);

      panel.add([dotG, name, count]);
    });

    const footerY = py + popH - 36;
    const savedToday = state.dailyStats.gardenSavings;
    const footText = this.scene.add
      .text(
        px + 18,
        footerY,
        savedToday > 0
          ? `Used automatically in kitchen · Saved ${formatTaka(savedToday)} today`
          : 'Used automatically in your kitchen before Taka.\nUnlocked ingredients never run out.',
        {
          fontFamily: FONTS.UI,
          fontSize: '11px',
          color: '#5C4434',
          lineSpacing: 3,
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0, 0.5);
    panel.add(footText);

    this.popoverLayer.add(panel);
  }

  // =========================================================================
  // 4. TACTILE COURTYARD ANIMATIONS (Harvest-to-Basket, Timber Build, Whispers)
  // =========================================================================

  private playHarvestToBasketAnimation(
    slot: CourtyardBedSlot,
    cropId: GardenCropId,
    yieldQty: number,
  ): void {
    const crop = GARDEN_CROP_BY_ID[cropId];
    const startX = slot.centerX;
    const startY = (slot.topY + slot.bottomY) / 2 - 14;
    const targetX = HARVEST_BASKET_POS.x;
    const targetY = HARVEST_BASKET_POS.y - 12;

    const rewardLabel = this.scene.add
      .text(startX, startY - 18, `+${yieldQty} ${crop.cropName}`, {
        fontFamily: FONTS.TITLE,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        stroke: '#2E5B29',
        strokeThickness: 5,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.fxLayer.add(rewardLabel);
    applyScreenPinnedScrollFactor(rewardLabel);

    const labelDur = this.reducedMotion ? 650 : 1050;
    this.scene.tweens.add({
      targets: rewardLabel,
      y: startY - (this.reducedMotion ? 34 : 68),
      alpha: 0,
      duration: labelDur,
      ease: 'Cubic.easeOut',
      onComplete: () => rewardLabel.destroy(),
    });

    if (this.reducedMotion) {
      return;
    }

    for (let i = 0; i < 4; i += 1) {
      const ox = startX + (i - 1.5) * 38;
      const oy = startY + (i % 2 === 0 ? -8 : 8);
      const token = this.scene.add.container(ox, oy);
      const g = this.scene.add.graphics();
      drawHarvestProduceIcon(g, cropId);
      token.add(g);
      this.fxLayer.add(token);
      applyScreenPinnedScrollFactor(token);

      const ctrlX = (ox + targetX) / 2;
      const ctrlY = Math.min(oy, targetY) - 110 - i * 12;
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(ox, oy),
        new Phaser.Math.Vector2(ctrlX, ctrlY),
        new Phaser.Math.Vector2(targetX, targetY),
      );

      const progress = { t: 0 };
      const point = new Phaser.Math.Vector2();
      this.scene.tweens.add({
        targets: progress,
        t: 1,
        duration: 540,
        delay: i * 65,
        ease: 'Quad.easeInOut',
        onUpdate: () => {
          curve.getPoint(progress.t, point);
          token.setPosition(point.x, point.y);
          token.setScale(1 - progress.t * 0.25);
          token.setAngle(progress.t * (i % 2 === 0 ? 18 : -18));
        },
        onComplete: () => {
          token.destroy();
          if (i === 3 && this.basketAnchor) {
            this.scene.tweens.add({
              targets: this.basketAnchor,
              scaleX: 1.1,
              scaleY: 0.92,
              duration: 110,
              yoyo: true,
              ease: 'Sine.easeOut',
            });
          }
        },
      });
    }
  }

  private playBuildWoodChips(slot: CourtyardBedSlot): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < 6; i += 1) {
      const chip = this.scene.add.graphics();
      chip.fillStyle(i % 2 === 0 ? 0xf1cf87 : 0xdca95d, 1);
      chip.fillRoundedRect(-4, -2, 8, 4, 1.5);
      chip.setPosition(
        slot.centerX + (i - 2.5) * 34,
        slot.bottomY - 8,
      );
      this.fxLayer.add(chip);
      applyScreenPinnedScrollFactor(chip);

      this.scene.tweens.add({
        targets: chip,
        x: chip.x + (i - 2.5) * 20,
        y: chip.y - 26 - (i % 2) * 14,
        alpha: 0,
        angle: (i % 2 === 0 ? 1 : -1) * 45,
        duration: 460,
        ease: 'Quad.easeOut',
        onComplete: () => chip.destroy(),
      });
    }
  }

  private showCourtyardWhisper(x: number, y: number, message: string): void {
    this.whisperTimer?.remove(false);
    this.whisperBanner?.destroy(true);

    const pill = this.createCourtyardWhisperPill(
      Math.max(160, Math.min(GAME_WIDTH - 160, x)),
      Math.max(82, y),
      message,
      0xfff9ea,
      COLORS.PLUM_INK_HEX,
    );
    this.fxLayer.add(pill);
    applyScreenPinnedScrollFactor(pill);
    this.whisperBanner = pill;

    this.whisperTimer = this.scene.time.delayedCall(2200, () => {
      if (this.whisperBanner === pill) {
        pill.destroy(true);
        this.whisperBanner = undefined;
      }
    });
  }

  // =========================================================================
  // 5. COMPACT HAND-DRAWN UI HELPERS
  // =========================================================================

  private createCourtyardWhisperPill(
    x: number,
    y: number,
    label: string,
    fillHex: number,
    textHex: string,
  ): Phaser.GameObjects.Container {
    const container = this.scene.add.container(x, y);
    const txt = this.scene.add
      .text(0, 0, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: textHex,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const w = Math.max(86, Math.ceil(txt.width) + 22);
    const h = 26;
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x2a1412, 0.2);
    bg.fillRoundedRect(-w / 2 + 1, -h / 2 + 2, w, h, 10);
    bg.fillStyle(fillHex, 0.96);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    bg.lineStyle(2, COLORS.PLUM_INK, 0.9);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    container.add([bg, txt]);
    return container;
  }

  private createWoodenPropSign(
    x: number,
    y: number,
    label: string,
  ): Phaser.GameObjects.Container {
    const container = this.scene.add.container(x, y);
    const txt = this.scene.add
      .text(0, 0, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#FFF8EC',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const w = Math.max(84, Math.ceil(txt.width) + 20);
    const h = 24;
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x5a3524, 0.94);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    bg.lineStyle(1.8, 0xf2d7a4, 0.85);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
    container.add([bg, txt]);
    return container;
  }

  private createCompactButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fillColor: number,
    textColor: string,
    enabled: boolean,
    onClick: () => void,
    fontSize = '12.5px',
  ): Phaser.GameObjects.Container {
    const container = this.scene.add.container(x, y);
    const g = this.scene.add.graphics();

    const drawState = (hovered: boolean) => {
      g.clear();
      if (enabled) {
        g.fillStyle(0x2a1412, 0.22);
        g.fillRoundedRect(-w / 2, -h / 2 + 2, w, h, 9);
      }
      g.fillStyle(fillColor, enabled ? 1 : 0.72);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 9);
      if (hovered && enabled) {
        g.fillStyle(0xffffff, 0.14);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, 9);
      }
      g.lineStyle(2, COLORS.PLUM_INK, enabled ? 0.92 : 0.45);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 9);
    };

    drawState(false);

    const txt = this.scene.add
      .text(0, 0, label, {
        fontFamily: FONTS.TITLE,
        fontSize,
        fontStyle: 'bold',
        color: textColor,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    container.add([g, txt]);

    if (enabled) {
      const hit = this.scene.add
        .zone(0, 0, w, h)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => drawState(true));
      hit.on('pointerout', () => drawState(false));
      hit.on('pointerdown', (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation();
        onClick();
      });
      container.add(hit);
    }

    return container;
  }
}
