import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import type { DecorationId } from '../shop/shopTypes';
import type { PlateState, ShellSlotState } from './prepState';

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
 * 6 radial shell positions around the center terracotta katori bowl, slightly foreshortened
 * to match the angled overhead hand-drawn perspective of the banana-leaf stoneware plate.
 */
const SLOT_OFFSETS: readonly SlotOffset[] = [
  { x: 0, y: -80 }, // 0: top
  { x: 94, y: -42 }, // 1: top-right
  { x: 94, y: 34 }, // 2: bottom-right
  { x: 0, y: 72 }, // 3: bottom
  { x: -94, y: 34 }, // 4: bottom-left
  { x: -94, y: -42 }, // 5: top-left
];

// Render back row -> center katori -> front row for authentic 2.5D overlap
const BACK_SLOT_INDICES = [0, 5, 1] as const;
const FRONT_SLOT_INDICES = [4, 2, 3] as const;
const KATORI_OFFSET_Y = -6;

interface SlotVisuals {
  container: Phaser.GameObjects.Container;
  guideRing: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Ellipse;
  shellImage: Phaser.GameObjects.Image;
  onionImage: Phaser.GameObjects.Image;
  cilantroImage: Phaser.GameObjects.Image;
  chiliPrimary: Phaser.GameObjects.Image;
  chiliExtra: Phaser.GameObjects.Image;
  bhajaMasalaSpecks: Phaser.GameObjects.Graphics;
  blackSaltSpecks: Phaser.GameObjects.Graphics;
  extraSpicyBadge: Phaser.GameObjects.Container;
  hitZone?: Phaser.GameObjects.Zone;
}

/**
 * Reusable layered visual renderer for a PlateState.
 * Used interactively at full scale on the Prep Station mat, and in compact display mode
 * on the front restaurant counter when serving Clara her finished plate.
 */
export class FuchkaPlateView extends Phaser.GameObjects.Container {
  private readonly interactiveMode: boolean;
  private readonly plateShadow: Phaser.GameObjects.Ellipse;
  private readonly brassThaliRim: Phaser.GameObjects.Graphics;
  private readonly plateImage: Phaser.GameObjects.Image;
  private readonly katoriShadow: Phaser.GameObjects.Ellipse;
  private readonly katoriImage: Phaser.GameObjects.Image;
  private readonly extraTokBadge: Phaser.GameObjects.Container;
  private readonly slotVisuals: SlotVisuals[] = [];

  private lastState: PlateState | null = null;
  private showEmptyGuides = false;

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

    this.add([this.plateShadow, this.brassThaliRim, this.plateImage]);

    // Optional plate-wide backdrop hit zone (lowest priority inside plate)
    if (this.interactiveMode && options.onPlateTap) {
      const plateHit = scene.add
        .zone(0, 0, 356, 274)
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

    // Center clay katori bowl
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

    // Subtle "2×" extra-tangy badge tucked neatly at the katori's lower rim
    this.extraTokBadge = this.createMiniBadge(scene, 0, KATORI_OFFSET_Y + 34, '2× TOK', 0xb64a22);
    this.extraTokBadge.setVisible(false);

    this.add([this.katoriShadow, this.katoriImage, this.extraTokBadge]);

    if (this.interactiveMode) {
      const katoriZone = scene.add
        .zone(0, KATORI_OFFSET_Y, 84, 72)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      katoriZone.on('pointerdown', () => {
        const pos = this.getKatoriWorldPosition();
        options.onKatoriTap?.(pos.x, pos.y);
      });
      this.add(katoriZone);
    }

    // Front-row shells render naturally in front of center katori
    for (const idx of FRONT_SLOT_INDICES) {
      const visual = this.slotVisuals[idx];
      if (visual) {
        this.add(visual.container);
      }
    }

    this.setVisible(false);
    scene.add.existing(this);
  }

  public setPlateStyle(tabletopDecoration: DecorationId): void {
    this.brassThaliRim.setVisible(tabletopDecoration === 'tabletop_brass_thali');
  }

  public setShowEmptyGuides(show: boolean): void {
    if (this.showEmptyGuides === show) {
      return;
    }
    this.showEmptyGuides = show;
    if (this.lastState) {
      for (let i = 0; i < this.slotVisuals.length; i += 1) {
        const slot = this.lastState.slots[i];
        const visual = this.slotVisuals[i];
        if (slot && visual) {
          visual.guideRing.setVisible(
            this.interactiveMode && show && slot.stage === 'empty',
          );
        }
      }
    }
  }

  public syncState(plate: PlateState, animateChanges = true): void {
    const prev = this.lastState;
    const plateJustAppeared = plate.hasPlate && (!prev || !prev.hasPlate);

    this.setVisible(plate.hasPlate);
    if (!plate.hasPlate) {
      this.lastState = plate;
      return;
    }

    if (plateJustAppeared && animateChanges) {
      const targetScale = this.scaleX;
      this.scene.tweens.killTweensOf(this);
      this.setScale(targetScale * 0.86);
      this.setAlpha(0.3);
      this.scene.tweens.add({
        targets: this,
        scaleX: targetScale,
        scaleY: targetScale,
        alpha: 1,
        duration: 210,
        ease: 'Back.easeOut',
      });
    }

    // Sync center katori bowl
    const katoriTexture =
      plate.tokLevel > 0 ? ASSET_KEYS.PREP_KATORI_FULL : ASSET_KEYS.PREP_KATORI_EMPTY;
    if (this.katoriImage.texture.key !== katoriTexture) {
      this.katoriImage.setTexture(katoriTexture);
    }
    this.extraTokBadge.setVisible(plate.tokLevel === 2);

    if (animateChanges && prev && plate.tokLevel > prev.tokLevel) {
      this.scene.tweens.killTweensOf(this.katoriImage);
      this.katoriImage.setScale(0.56);
      this.scene.tweens.add({
        targets: this.katoriImage,
        scaleX: 0.62,
        scaleY: 0.52,
        duration: 110,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
    }

    // Sync all 6 radial slots
    for (let i = 0; i < this.slotVisuals.length; i += 1) {
      const visual = this.slotVisuals[i];
      const slot = plate.slots[i];
      if (!visual || !slot) {
        continue;
      }
      const prevSlot = prev?.slots[i];
      this.syncSlotVisual(visual, slot, prevSlot, animateChanges);
    }

    this.lastState = plate;
  }

  public getSlotWorldPosition(slotIndex: number): { x: number; y: number } {
    const offset = SLOT_OFFSETS[slotIndex] ?? { x: 0, y: 0 };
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
    const dx = (worldX - this.x) / (196 * this.scaleX);
    const dy = (worldY - this.y) / (152 * this.scaleY);
    return dx * dx + dy * dy <= 1.15;
  }

  public isOverKatori(worldX: number, worldY: number): boolean {
    const pos = this.getKatoriWorldPosition();
    const dx = worldX - pos.x;
    const dy = worldY - pos.y;
    return Math.hypot(dx, dy) <= 58 * this.scaleX;
  }

  public findNearestSlot(
    worldX: number,
    worldY: number,
    maxDistance = 68,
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

  private createSlotVisuals(
    scene: Phaser.Scene,
    slotIndex: number,
    options: FuchkaPlateViewOptions,
  ): SlotVisuals {
    const offset = SLOT_OFFSETS[slotIndex] ?? { x: 0, y: 0 };
    const container = scene.add.container(offset.x, offset.y);

    // Subtle dashed placement ring visible only when dragging/placing shells
    const guideRing = scene.add.graphics();
    guideRing.lineStyle(2.2, 0xfff8e6, 0.72);
    guideRing.strokeEllipse(0, 2, 64, 52);
    guideRing.fillStyle(0xfff8e6, 0.14);
    guideRing.fillEllipse(0, 2, 62, 50);
    guideRing.setVisible(false);

    const shadow = scene.add.ellipse(2, 12, 66, 46, COLORS.PLUM_INK, 0.24);
    shadow.setVisible(false);

    const shellImage = scene.add
      .image(0, 0, ASSET_KEYS.PREP_SHELL_WHOLE)
      .setScale(0.54)
      .setVisible(false);

    const onionImage = scene.add
      .image(-5, -8, ASSET_KEYS.PREP_GARNISH_ONION)
      .setScale(0.34)
      .setVisible(false);

    const cilantroImage = scene.add
      .image(1, -13, ASSET_KEYS.PREP_GARNISH_CILANTRO)
      .setScale(0.29)
      .setVisible(false);

    const chiliPrimary = scene.add
      .image(6, -6, ASSET_KEYS.PREP_GARNISH_CHILI)
      .setScale(0.3)
      .setVisible(false);

    const chiliExtra = scene.add
      .image(-8, -3, ASSET_KEYS.PREP_GARNISH_CHILI)
      .setScale(0.26)
      .setFlipX(true)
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

    const extraSpicyBadge = this.createMiniBadge(scene, 20, -24, '2×', 0xc93b2b);
    extraSpicyBadge.setVisible(false);

    container.add([
      guideRing,
      shadow,
      shellImage,
      onionImage,
      chiliPrimary,
      chiliExtra,
      cilantroImage,
      bhajaMasalaSpecks,
      blackSaltSpecks,
      extraSpicyBadge,
    ]);

    let hitZone: Phaser.GameObjects.Zone | undefined;
    if (this.interactiveMode) {
      hitZone = scene.add
        .zone(0, 0, 78, 70)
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

        const onMove = (movePtr: Phaser.Input.Pointer): void => {
          if (!isTrackingDrag || dragTriggered) return;
          const slot = this.lastState?.slots[slotIndex];
          if (!slot || slot.stage === 'empty') return;
          const dist = Math.hypot(
            movePtr.worldX - downPointerX,
            movePtr.worldY - downPointerY,
          );
          if (dist >= 16) {
            dragTriggered = true;
            isTrackingDrag = false;
            scene.input.off('pointermove', onMove);
            scene.input.off('pointerup', onUp);
            options.onSlotDragStart?.(slotIndex, movePtr);
          }
        };

        const onUp = (): void => {
          scene.input.off('pointermove', onMove);
          scene.input.off('pointerup', onUp);
          if (!isTrackingDrag || dragTriggered) {
            isTrackingDrag = false;
            return;
          }
          isTrackingDrag = false;
          const pos = this.getSlotWorldPosition(slotIndex);
          options.onSlotTap?.(slotIndex, pos.x, pos.y);
        };

        scene.input.on('pointermove', onMove);
        scene.input.on('pointerup', onUp);
      });

      container.add(hitZone);
    }

    return {
      container,
      guideRing,
      shadow,
      shellImage,
      onionImage,
      cilantroImage,
      chiliPrimary,
      chiliExtra,
      bhajaMasalaSpecks,
      blackSaltSpecks,
      extraSpicyBadge,
      hitZone,
    };
  }

  private syncSlotVisual(
    visual: SlotVisuals,
    slot: ShellSlotState,
    prevSlot: ShellSlotState | undefined,
    animateChanges: boolean,
  ): void {
    const isOccupied = slot.stage !== 'empty';
    visual.guideRing.setVisible(
      this.interactiveMode && this.showEmptyGuides && !isOccupied,
    );
    visual.shadow.setVisible(isOccupied);
    visual.shellImage.setVisible(isOccupied);

    if (!isOccupied) {
      visual.onionImage.setVisible(false);
      visual.cilantroImage.setVisible(false);
      visual.chiliPrimary.setVisible(false);
      visual.chiliExtra.setVisible(false);
      visual.bhajaMasalaSpecks.setVisible(false);
      visual.blackSaltSpecks.setVisible(false);
      visual.extraSpicyBadge.setVisible(false);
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
    visual.extraSpicyBadge.setVisible(isFilled && slot.chiliLevel >= 2);

    const changed =
      animateChanges &&
      prevSlot !== undefined &&
      (prevSlot.stage !== slot.stage ||
        prevSlot.hasOnion !== slot.hasOnion ||
        prevSlot.hasCilantro !== slot.hasCilantro ||
        prevSlot.chiliLevel !== slot.chiliLevel ||
        Boolean(prevSlot.hasBhajaMasala) !== Boolean(slot.hasBhajaMasala) ||
        Boolean(prevSlot.hasBlackSalt) !== Boolean(slot.hasBlackSalt));

    if (changed) {
      this.scene.tweens.killTweensOf(visual.container);
      visual.container.setScale(1);
      this.scene.tweens.add({
        targets: visual.container,
        scaleX: 1.12,
        scaleY: 0.92,
        duration: 95,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }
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
