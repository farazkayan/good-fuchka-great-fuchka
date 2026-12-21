import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../constants';
import {
  getItemTextureKey,
  RestaurantAssetLoader,
  STRUCTURAL_TEXTURE_KEYS,
} from '../customization/RestaurantAssetLoader';
import { SurfaceCompositor } from '../customization/SurfaceCompositor';
import { createDefaultRestaurantLayout } from '../customization/customizationManager';
import type {
  CustomizationCategoryId,
  CustomizationTarget,
  RestaurantLayoutData,
} from '../customization/customizationTypes';
import {
  resolveExteriorBackdrop,
  type ExteriorBackdropSelection,
} from '../customization/exteriorResolver';
import {
  COUNTER_SLAB_FRONT_LIP_Y,
  COUNTER_SLAB_HEIGHT,
  COUNTER_SLAB_TOP_Y,
  findCustomizationTargetAtPoint,
  getAnchorById,
  isAnchorActiveInLayout,
  resolveAnchorWorldPosition,
  RESTAURANT_ANCHORS,
  SHELL_LOGICAL_HEIGHT,
  SHELL_LOGICAL_WIDTH,
  SHELL_OFFSET_Y,
  SURFACE_REGIONS_BY_TYPE,
} from '../customization/restaurantAnchors';
import { getCatalogItemById } from '../customization/restaurantCatalog';
import type { DecorationCategory, DecorationId } from '../shop/shopTypes';
import { uiSound } from '../utils/audio';

/**
 * Renders the live Maple Row Bengali fuchka cafe interior in cleanly separated
 * depth layers powered by the Task 017 customisation system:
 *   - Depth 1:   Dynamic Maple Row exterior (16 season × time-of-day plates) visible through windows/door
 *   - Depth 2:   Translucent window glass sheen overlay
 *   - Depth 3:   Approved `interior_shell_master.png` architectural shell
 *   - Depth 4:   Masked wall plaster finish composite (brick/timber/frames preserved)
 *   - Depth 5:   Perspective-projected masked floor finish composite (sun shafts preserved)
 *   - Depth 6–15: Independent anchor sprites (rugs, windows, wall decor, sconces, benches,
 *                 chairs, tables/bistro sets, parented tabletops, plants, ceiling pendants + glows, garlands)
 *   - Depth 16:  Subtle golden-hour/dusk tint (owned by CounterView)
 *   - Depth 20:  CustomerSprite (hidden during live decoration mode)
 *   - Depth 29–30: Foreground oak counter slab + masked counter finish + warm wood apron
 *   - Depth 31–32: Interactive foreground props (POS register, tip jar, spice caddy) + runners
 *   - Depth 48:  Restrained Decoration Mode interactive anchor dots & selection highlight
 */
export class RestaurantBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly onMyPadClick?: () => void;
  private readonly assetLoader: RestaurantAssetLoader;
  private readonly surfaceCompositor: SurfaceCompositor;

  private exteriorImage!: Phaser.GameObjects.Image;
  private glassSheenImage!: Phaser.GameObjects.Image;
  private shellImage!: Phaser.GameObjects.Image;
  private wallOverlayImage!: Phaser.GameObjects.Image;
  private floorOverlayImage!: Phaser.GameObjects.Image;
  private counterSlabImage!: Phaser.GameObjects.Image;
  private counterFinishOverlay!: Phaser.GameObjects.Image;
  private counterCabinetApron!: Phaser.GameObjects.Graphics;

  private readonly anchorSprites = new Map<string, Phaser.GameObjects.Image>();
  private readonly anchorShadows = new Map<string, Phaser.GameObjects.Ellipse>();
  private readonly anchorGlows = new Map<string, Phaser.GameObjects.Graphics>();

  private tipJarSprite!: Phaser.GameObjects.Image;
  private tipJarBaseScale = 0.41;
  private readonly counterPropSprites: Phaser.GameObjects.Image[] = [];
  private lampGlowTweens: Phaser.Tweens.Tween[] = [];
  private reducedMotion = false;

  // Legacy counter runner compatibility
  private jamdaniRunner!: Phaser.GameObjects.Graphics;
  private forestRunner!: Phaser.GameObjects.Graphics;
  private slateRunner!: Phaser.GameObjects.Graphics;

  // Decoration Mode state & subtle contextual highlight graphics
  private isDecorating = false;
  private currentLayout: RestaurantLayoutData = createDefaultRestaurantLayout();
  private currentExterior: ExteriorBackdropSelection = resolveExteriorBackdrop(1, 720, false);
  private selectedTarget: CustomizationTarget | null = null;
  private hoveredTarget: CustomizationTarget | null = null;
  private activeCategory: CustomizationCategoryId | null = null;
  private onTargetSelected?: (target: CustomizationTarget) => void;
  private decorHighlightGraphics!: Phaser.GameObjects.Graphics;
  private decorMarkersGraphics!: Phaser.GameObjects.Graphics;
  private renderGeneration = 0;

  public constructor(
    scene: Phaser.Scene,
    offsetX = 0,
    onMyPadClick?: () => void,
  ) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.onMyPadClick = onMyPadClick;
    this.assetLoader = new RestaurantAssetLoader(scene);
    this.surfaceCompositor = new SurfaceCompositor(scene, this.assetLoader);

    this.buildArchitecturalLayers();
    this.buildLegacyCounterRunners();
    this.buildForegroundCounterAndProps();
    this.buildDecorationOverlayGraphics();
    this.bindDecorationPointerHandlers();

    // Kick off initial structural + default layout load immediately
    void this.applyCustomizationLayout(this.currentLayout, this.currentExterior);
  }

  public getAssetLoader(): RestaurantAssetLoader {
    return this.assetLoader;
  }

  public setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) {
      return;
    }
    this.reducedMotion = reduced;
    this.refreshLightGlowTweens();
  }

  /**
   * Subtle diegetic bounce + rising warm coin glint when a customer leaves a tip.
   */
  public playTipJarBounce(reducedMotion = this.reducedMotion): void {
    if (!this.tipJarSprite || !this.tipJarSprite.active) {
      return;
    }
    const base = this.tipJarBaseScale;
    this.scene.tweens.killTweensOf(this.tipJarSprite);
    this.tipJarSprite.setScale(base).setAngle(0);

    if (reducedMotion) {
      return;
    }

    this.scene.tweens.add({
      targets: this.tipJarSprite,
      scaleX: base * 1.11,
      scaleY: base * 0.9,
      angle: 5,
      duration: 105,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.tipJarSprite.active) {
          this.tipJarSprite.setScale(this.tipJarBaseScale).setAngle(0);
        }
      },
    });

    const coinX = this.tipJarSprite.x;
    const coinY = this.tipJarSprite.y - 56;
    const coin = this.scene.add
      .circle(coinX, coinY - 22, 6.5, COLORS.MARIGOLD_BRIGHT, 0.98)
      .setStrokeStyle(1.8, COLORS.PLUM_INK, 0.95)
      .setDepth(36);

    this.scene.tweens.add({
      targets: coin,
      y: coinY + 6,
      scaleX: 0.72,
      scaleY: 0.72,
      alpha: 0,
      duration: 260,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (coin.active) coin.destroy();
      },
    });
  }

  /**
   * Preserves legacy After-Hours Shop counter accents (Brass Tip Jar & Counter Runners).
   */
  public applyDecorations(
    equipped: Readonly<Record<DecorationCategory, DecorationId>>,
  ): void {
    this.jamdaniRunner.setVisible(
      !this.isDecorating && equipped.counter === 'counter_jamdani_runner',
    );
    this.forestRunner.setVisible(
      !this.isDecorating && equipped.counter === 'counter_forest_runner',
    );
    this.slateRunner.setVisible(
      !this.isDecorating && equipped.counter === 'counter_slate_runner',
    );

    const useBrassTipPot = equipped.counter === 'counter_brass_tip_jar';
    const nextTipKey = useBrassTipPot
      ? ASSET_KEYS.SHOP_DECO_BRASS_TIP_JAR
      : ASSET_KEYS.COUNTER_TIP_JAR;
    this.tipJarBaseScale = useBrassTipPot ? 0.45 : 0.39;
    if (this.tipJarSprite.texture.key !== nextTipKey) {
      this.tipJarSprite.setTexture(nextTipKey);
    }
    this.tipJarSprite.setScale(this.tipJarBaseScale);
  }

  /**
   * Applies the full Task 017 layout (global surfaces + all independent anchors +
   * dynamic Maple Row exterior), lazily loading any newly needed textures.
   */
  public async applyCustomizationLayout(
    layout: RestaurantLayoutData,
    exterior: ExteriorBackdropSelection,
  ): Promise<void> {
    this.currentLayout = layout;
    this.currentExterior = exterior;
    const gen = ++this.renderGeneration;

    await Promise.all([
      this.assetLoader.ensureStructuralAssets(),
      this.assetLoader.ensureExteriorLoaded(exterior),
      this.assetLoader.ensureLayoutAssets(layout),
    ]);

    if (gen !== this.renderGeneration || !this.scene.sys || !this.scene.sys.isActive()) {
      return;
    }

    this.applyStructuralTextures(exterior);
    this.applySurfaceComposites(layout);
    this.applyAnchorSprites(layout);
    this.redrawDecorationHighlights();
  }

  public setDecorationMode(
    active: boolean,
    onSelectTarget?: (target: CustomizationTarget) => void,
  ): void {
    this.isDecorating = active;
    this.onTargetSelected = onSelectTarget;
    if (!active) {
      this.selectedTarget = null;
      this.hoveredTarget = null;
      this.activeCategory = null;
    }

    // Gently fade counter props slightly during decoration mode so the full counter surface is legible & clickable
    for (const prop of this.counterPropSprites) {
      prop.setAlpha(active ? 0.38 : 1);
      if (active) {
        prop.disableInteractive();
      } else {
        prop.setInteractive({ useHandCursor: true });
      }
    }

    this.decorHighlightGraphics.setVisible(active);
    this.decorMarkersGraphics.setVisible(active);
    this.redrawDecorationHighlights();
  }

  public setDecorationSelection(
    target: CustomizationTarget | null,
    activeCategory: CustomizationCategoryId | null,
  ): void {
    this.selectedTarget = target;
    this.activeCategory = activeCategory;
    this.redrawDecorationHighlights();
  }

  private buildArchitecturalLayers(): void {
    const ox = this.offsetX;

    // Fallback backdrop until structural shell image finishes decoding (<100ms)
    this.exteriorImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setDepth(1);

    this.glassSheenImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setAlpha(0.64)
      .setVisible(false)
      .setDepth(2);

    this.shellImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setVisible(false)
      .setDepth(3);

    this.wallOverlayImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setVisible(false)
      .setDepth(4);

    this.floorOverlayImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setVisible(false)
      .setDepth(5);
  }

  private buildLegacyCounterRunners(): void {
    const ox = this.offsetX;
    const runnerX = ox + 468;
    const runnerY = COUNTER_SLAB_TOP_Y + 14;
    const runnerW = 468;
    const runnerH = 50;

    this.jamdaniRunner = this.scene.add.graphics().setDepth(31).setVisible(false);
    this.jamdaniRunner.fillStyle(COLORS.PLUM_INK, 0.16);
    this.jamdaniRunner.fillRoundedRect(runnerX + 2, runnerY + 4, runnerW, runnerH, 10);
    this.jamdaniRunner.fillStyle(0xb64342, 0.92);
    this.jamdaniRunner.fillRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.jamdaniRunner.lineStyle(2.2, COLORS.PLUM_INK, 0.92);
    this.jamdaniRunner.strokeRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.jamdaniRunner.lineStyle(1.6, 0xfdf2dc, 0.85);
    this.jamdaniRunner.strokeRoundedRect(
      runnerX + 7,
      runnerY + 6,
      runnerW - 14,
      runnerH - 12,
      6,
    );

    this.forestRunner = this.scene.add.graphics().setDepth(31).setVisible(false);
    this.forestRunner.fillStyle(COLORS.PLUM_INK, 0.16);
    this.forestRunner.fillRoundedRect(runnerX + 2, runnerY + 4, runnerW, runnerH, 10);
    this.forestRunner.fillStyle(0x1e5c42, 0.92);
    this.forestRunner.fillRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.forestRunner.lineStyle(2.2, COLORS.PLUM_INK, 0.92);
    this.forestRunner.strokeRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.forestRunner.lineStyle(1.8, 0xe5a638, 0.9);
    this.forestRunner.strokeRoundedRect(
      runnerX + 7,
      runnerY + 6,
      runnerW - 14,
      runnerH - 12,
      6,
    );

    this.slateRunner = this.scene.add.graphics().setDepth(31).setVisible(false);
    this.slateRunner.fillStyle(COLORS.PLUM_INK, 0.16);
    this.slateRunner.fillRoundedRect(runnerX + 2, runnerY + 4, runnerW, runnerH, 10);
    this.slateRunner.fillStyle(0x4a6072, 0.92);
    this.slateRunner.fillRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.slateRunner.lineStyle(2.2, COLORS.PLUM_INK, 0.92);
    this.slateRunner.strokeRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.slateRunner.lineStyle(1.8, 0x9ebe96, 0.88);
    this.slateRunner.strokeRoundedRect(
      runnerX + 7,
      runnerY + 6,
      runnerW - 14,
      runnerH - 12,
      6,
    );
  }

  private buildForegroundCounterAndProps(): void {
    const ox = this.offsetX;

    // Warm hand-painted oak front cabinet apron beneath the counter slab bevel (y = 636..720)
    this.counterCabinetApron = this.scene.add.graphics().setDepth(29);
    this.drawCounterCabinetApron(0x8a5c3a, 0x6c4327);

    // Master oak counter slab (switches to cropped counter_slab_oak_default once decoded)
    this.counterSlabImage = this.scene.add
      .image(ox, COUNTER_SLAB_TOP_Y - 12, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
      .setDepth(30);

    // Masked alternative counter surface finish composite
    this.counterFinishOverlay = this.scene.add
      .image(ox, COUNTER_SLAB_TOP_Y - 12, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
      .setVisible(false)
      .setDepth(30.4);

    // Subtle grounded contact shadows for foreground counter props
    const shadows = this.scene.add.graphics().setDepth(31);
    shadows.fillStyle(COLORS.PLUM_INK, 0.16);
    shadows.fillEllipse(ox + 108, 640, 140, 20);
    shadows.fillEllipse(ox + 424, 634, 68, 14);
    shadows.fillEllipse(ox + 1172, 628, 136, 18);

    const posRegister = this.scene.add
      .image(ox + 108, 644, ASSET_KEYS.COUNTER_POS_REGISTER)
      .setOrigin(0.5, 1)
      .setScale(0.44)
      .setDepth(32);

    this.tipJarSprite = this.scene.add
      .image(ox + 424, 638, ASSET_KEYS.COUNTER_TIP_JAR)
      .setOrigin(0.5, 1)
      .setScale(this.tipJarBaseScale)
      .setDepth(32);

    const spiceCaddy = this.scene.add
      .image(ox + 1172, 632, ASSET_KEYS.COUNTER_SPICE_CADDY)
      .setOrigin(0.5, 1)
      .setScale(0.42)
      .setDepth(32);

    this.counterPropSprites.push(posRegister, this.tipJarSprite, spiceCaddy);

    const interactiveProps: readonly {
      sprite: Phaser.GameObjects.Image;
      getBaseScale: () => number;
      wiggleAngle: number;
    }[] = [
      { sprite: posRegister, getBaseScale: () => 0.44, wiggleAngle: 0 },
      {
        sprite: this.tipJarSprite,
        getBaseScale: () => this.tipJarBaseScale,
        wiggleAngle: 4,
      },
      { sprite: spiceCaddy, getBaseScale: () => 0.42, wiggleAngle: -2.5 },
    ];

    for (const item of interactiveProps) {
      item.sprite.setInteractive({ useHandCursor: true });

      item.sprite.on('pointerover', () => {
        if (this.isDecorating) return;
        const base = item.getBaseScale();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: base * 1.035,
          duration: 120,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerout', () => {
        if (this.isDecorating) return;
        const base = item.getBaseScale();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: base,
          angle: 0,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerdown', () => {
        if (this.isDecorating) return;
        const base = item.getBaseScale();
        uiSound.playTap();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scaleX: base * 1.06,
          scaleY: base * 0.94,
          angle: item.wiggleAngle,
          duration: 95,
          yoyo: true,
          ease: 'Back.easeOut',
          onComplete: () => {
            item.sprite.setScale(item.getBaseScale()).setAngle(0);
          },
        });
      });

      if (item.sprite === posRegister && this.onMyPadClick) {
        item.sprite.on('pointerup', () => {
          if (this.isDecorating) return;
          this.onMyPadClick?.();
        });
      }
    }
  }

  private drawCounterCabinetApron(baseFill: number, panelShadow: number): void {
    const ox = this.offsetX;
    const g = this.counterCabinetApron;
    g.clear();
    const topY = COUNTER_SLAB_FRONT_LIP_Y - 10;
    const h = GAME_HEIGHT - topY;
    g.fillStyle(baseFill, 1);
    g.fillRect(ox, topY, GAME_WIDTH, h);
    // Subtle recessed timber cabinet moulding panels
    g.fillStyle(panelShadow, 0.35);
    g.fillRect(ox, topY, GAME_WIDTH, 10);
    const panelCount = 4;
    const gap = 22;
    const panelW = (GAME_WIDTH - gap * (panelCount + 1)) / panelCount;
    for (let i = 0; i < panelCount; i++) {
      const px = ox + gap + i * (panelW + gap);
      g.fillStyle(panelShadow, 0.24);
      g.fillRoundedRect(px, topY + 18, panelW, h - 28, 6);
      g.lineStyle(2, COLORS.PLUM_INK, 0.42);
      g.strokeRoundedRect(px, topY + 18, panelW, h - 28, 6);
    }
  }

  private applyStructuralTextures(exterior: ExteriorBackdropSelection): void {
    if (this.scene.textures.exists(exterior.textureKey)) {
      this.exteriorImage
        .setTexture(exterior.textureKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }

    if (this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.GLASS_SHEEN)) {
      this.glassSheenImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.GLASS_SHEEN)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setAlpha(0.58)
        .setVisible(true);
    }

    if (this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.SHELL)) {
      this.shellImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.SHELL)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }

    if (this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT)) {
      this.counterSlabImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT)
        .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
        .setVisible(true);
    }
  }

  private applySurfaceComposites(layout: RestaurantLayoutData): void {
    // 1. Masked Wall Finish
    const wallKey = this.surfaceCompositor.getOrCreateWallComposite(
      layout.surfaces.wall,
    );
    if (wallKey && this.scene.textures.exists(wallKey)) {
      this.wallOverlayImage
        .setTexture(wallKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    } else {
      this.wallOverlayImage.setVisible(false);
    }

    // 2. Perspective-Projected Masked Floor Finish
    const floorKey = this.surfaceCompositor.getOrCreateFloorComposite(
      layout.surfaces.floor,
    );
    if (floorKey && this.scene.textures.exists(floorKey)) {
      this.floorOverlayImage
        .setTexture(floorKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    } else {
      this.floorOverlayImage.setVisible(false);
    }

    // 3. Contour-Preserving Masked Counter Slab Finish
    const counterKey = this.surfaceCompositor.getOrCreateCounterComposite(
      layout.surfaces.counter,
    );
    if (counterKey && this.scene.textures.exists(counterKey)) {
      this.counterFinishOverlay
        .setTexture(counterKey)
        .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
        .setVisible(true);
    } else {
      this.counterFinishOverlay.setVisible(false);
    }

    // Harmonize counter cabinet apron subtly with chosen counter finish
    if (layout.surfaces.counter === 'counter_finish_forest_green') {
      this.drawCounterCabinetApron(0x285640, 0x1a3b2b);
    } else if (layout.surfaces.counter === 'counter_finish_charcoal_soapstone') {
      this.drawCounterCabinetApron(0x46484c, 0x2c2e32);
    } else if (layout.surfaces.counter === 'counter_finish_smoked_walnut') {
      this.drawCounterCabinetApron(0x5b3c28, 0x3e2719);
    } else if (layout.surfaces.counter === 'counter_finish_ivory_marble') {
      this.drawCounterCabinetApron(0x9a7554, 0x775639);
    } else {
      this.drawCounterCabinetApron(0x8a5c3a, 0x6c4327);
    }
  }

  private applyAnchorSprites(layout: RestaurantLayoutData): void {
    const ox = this.offsetX;

    for (const anchor of RESTAURANT_ANCHORS) {
      const active = isAnchorActiveInLayout(anchor.id, layout);
      const itemId = active ? (layout.anchors[anchor.id] ?? null) : null;
      const item = itemId ? getCatalogItemById(itemId) : null;
      const texKey = item ? getItemTextureKey(item) : null;

      const existingSprite = this.anchorSprites.get(anchor.id);
      const existingShadow = this.anchorShadows.get(anchor.id);
      const existingGlow = this.anchorGlows.get(anchor.id);

      if (!item || !texKey || !this.scene.textures.exists(texKey)) {
        existingSprite?.setVisible(false);
        existingShadow?.setVisible(false);
        existingGlow?.setVisible(false);
        continue;
      }

      const pos = resolveAnchorWorldPosition(anchor);
      const worldX = ox + pos.x;
      const worldY = pos.y + (item.offsetY ?? 0);

      let sprite = existingSprite;
      if (!sprite) {
        sprite = this.scene.add.image(worldX, worldY, texKey);
        this.anchorSprites.set(anchor.id, sprite);
      } else if (sprite.texture.key !== texKey) {
        sprite.setTexture(texKey);
      }

      // Fit cleanly inside anchor fitWidth x fitHeight while preserving natural aspect ratio
      const srcW = Math.max(1, sprite.width);
      const srcH = Math.max(1, sprite.height);
      const scaleAdjust = item.scaleAdjust ?? 1;
      const fitScale =
        Math.min(anchor.fitWidth / srcW, anchor.fitHeight / srcH) * scaleAdjust;

      sprite
        .setPosition(worldX, worldY)
        .setOrigin(anchor.originX, anchor.originY)
        .setScale(fitScale)
        .setAngle(anchor.rotationDeg)
        .setFlipX(Boolean(anchor.flipX))
        .setDepth(anchor.depth)
        .setVisible(true);

      // Soft contact shadow for grounded floor furniture & plants (not rugs/windows/lights)
      const needsFloorShadow =
        anchor.category === 'tables' ||
        anchor.category === 'chairs' ||
        anchor.category === 'benches' ||
        anchor.category === 'plants';
      if (needsFloorShadow) {
        const shadowW = Math.min(anchor.fitWidth * 0.82, sprite.displayWidth * 0.82);
        const shadowH = Math.max(12, Math.round(shadowW * 0.16));
        let shadow = existingShadow;
        if (!shadow) {
          shadow = this.scene.add.ellipse(
            worldX,
            worldY - 2,
            shadowW,
            shadowH,
            COLORS.PLUM_INK,
            0.16,
          );
          this.anchorShadows.set(anchor.id, shadow);
        }
        shadow
          .setPosition(worldX, worldY - 2)
          .setSize(shadowW, shadowH)
          .setDepth(anchor.depth - 0.15)
          .setVisible(true);
      } else {
        existingShadow?.setVisible(false);
      }

      // Subtle warm glow halo beneath equipped ceiling pendants & wall sconces
      const isLightFixture =
        anchor.category === 'ceiling_lights' || anchor.category === 'wall_lights';
      if (isLightFixture) {
        let glow = existingGlow;
        if (!glow) {
          glow = this.scene.add.graphics();
          this.anchorGlows.set(anchor.id, glow);
        }
        const glowY =
          anchor.category === 'ceiling_lights'
            ? worldY + sprite.displayHeight * 0.85
            : worldY;
        const rOuter = anchor.category === 'ceiling_lights' ? 46 : 32;
        const rInner = anchor.category === 'ceiling_lights' ? 22 : 16;
        glow.clear();
        glow.fillStyle(COLORS.LANTERN_GLOW, 0.13);
        glow.fillCircle(worldX, glowY, rOuter);
        glow.fillStyle(COLORS.LANTERN_GLOW, 0.1);
        glow.fillCircle(worldX, glowY, rInner);
        glow.setDepth(anchor.depth - 0.1).setVisible(true);
      } else {
        existingGlow?.setVisible(false);
      }
    }

    this.refreshLightGlowTweens();
  }

  private refreshLightGlowTweens(): void {
    for (const tw of this.lampGlowTweens) {
      tw.stop();
    }
    this.lampGlowTweens = [];

    const visibleGlows = Array.from(this.anchorGlows.values()).filter(
      (g) => g.visible,
    );
    if (this.reducedMotion) {
      for (const glow of visibleGlows) {
        glow.setAlpha(0.75);
      }
      return;
    }

    visibleGlows.forEach((glow, idx) => {
      glow.setAlpha(1);
      const tw = this.scene.tweens.add({
        targets: glow,
        alpha: 0.52,
        duration: 2200,
        delay: idx * 360,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.lampGlowTweens.push(tw);
    });
  }

  private buildDecorationOverlayGraphics(): void {
    this.decorHighlightGraphics = this.scene.add
      .graphics()
      .setDepth(47)
      .setVisible(false);
    this.decorMarkersGraphics = this.scene.add
      .graphics()
      .setDepth(48)
      .setVisible(false);
  }

  private bindDecorationPointerHandlers(): void {
    const isDomUiEvent = (pointer: Phaser.Input.Pointer): boolean => {
      const evt = pointer.event as Event | undefined;
      if (!evt || !(evt.target instanceof Element)) return false;
      return Boolean(evt.target.closest('#decoration-mode-overlay'));
    };

    const onMove = (pointer: Phaser.Input.Pointer): void => {
      if (!this.isDecorating || isDomUiEvent(pointer)) {
        if (this.hoveredTarget) {
          this.hoveredTarget = null;
          this.redrawDecorationHighlights();
        }
        return;
      }
      const localX = pointer.worldX - this.offsetX;
      const localY = pointer.worldY;
      const hit = findCustomizationTargetAtPoint(
        localX,
        localY,
        this.currentLayout,
        { includeEmptyAnchors: true },
      );
      if (JSON.stringify(hit) !== JSON.stringify(this.hoveredTarget)) {
        this.hoveredTarget = hit;
        this.scene.input.setDefaultCursor(hit ? 'pointer' : 'default');
        this.redrawDecorationHighlights();
      }
    };

    const onDown = (pointer: Phaser.Input.Pointer): void => {
      if (!this.isDecorating || isDomUiEvent(pointer)) {
        return;
      }
      const localX = pointer.worldX - this.offsetX;
      const localY = pointer.worldY;
      if (localX < 0 || localX > GAME_WIDTH || localY < 0 || localY > GAME_HEIGHT) {
        return;
      }
      const hit = findCustomizationTargetAtPoint(
        localX,
        localY,
        this.currentLayout,
        { includeEmptyAnchors: true },
      );
      if (hit) {
        uiSound.playTap();
        this.onTargetSelected?.(hit);
      }
    };

    this.scene.input.on('pointermove', onMove);
    this.scene.input.on('pointerdown', onDown);

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.input.off('pointermove', onMove);
      this.scene.input.off('pointerdown', onDown);
      for (const tw of this.lampGlowTweens) {
        tw.stop();
      }
    });
  }

  private redrawDecorationHighlights(): void {
    if (!this.isDecorating) return;
    const hg = this.decorHighlightGraphics;
    const mg = this.decorMarkersGraphics;
    const ox = this.offsetX;
    hg.clear();
    mg.clear();

    // 1. Calm, restrained anchor markers: only show pins for the active category, selected, or hovered slot
    for (const anchor of RESTAURANT_ANCHORS) {
      if (!isAnchorActiveInLayout(anchor.id, this.currentLayout)) continue;
      const isOccupied = Boolean(this.currentLayout.anchors[anchor.id]);
      const isSelected =
        this.selectedTarget?.kind === 'anchor' &&
        this.selectedTarget.anchorId === anchor.id;
      const isHovered =
        this.hoveredTarget?.kind === 'anchor' &&
        this.hoveredTarget.anchorId === anchor.id;
      const matchesCategory =
        this.activeCategory !== null &&
        anchor.allowedCategories.includes(
          this.activeCategory as typeof anchor.category,
        );

      if (matchesCategory || isSelected || isHovered) {
        const pos = resolveAnchorWorldPosition(anchor);
        const mx = ox + pos.x;
        const my = pos.y + anchor.hitOffsetY;
        const r = isSelected ? 12 : isHovered ? 11 : 9;

        mg.fillStyle(COLORS.PLUM_INK, 0.24);
        mg.fillCircle(mx, my + 2, r + 1);
        mg.fillStyle(
          isSelected ? 0xe5a638 : isHovered ? 0xfff0c8 : 0xfffbf2,
          isSelected ? 0.96 : 0.88,
        );
        mg.fillCircle(mx, my, r);
        mg.lineStyle(isSelected ? 2.6 : 1.8, COLORS.PLUM_INK, 0.9);
        mg.strokeCircle(mx, my, r);

        if (!isOccupied) {
          const arm = Math.max(3, Math.round(r * 0.42));
          mg.lineStyle(1.9, COLORS.PLUM_INK, 0.9);
          mg.lineBetween(mx - arm, my, mx + arm, my);
          mg.lineBetween(mx, my - arm, mx, my + arm);
        } else {
          mg.fillStyle(isSelected ? COLORS.PLUM_INK : 0x1a6b48, 0.95);
          mg.fillCircle(mx, my, 3);
        }
      }
    }

    // 2. Restrained highlight outline on hovered target (soft cream) & selected target (warm marigold)
    if (
      this.hoveredTarget &&
      JSON.stringify(this.hoveredTarget) !== JSON.stringify(this.selectedTarget)
    ) {
      this.drawTargetHighlight(hg, this.hoveredTarget, 0xfff7e2, 0.08, 0xfff7e2, 0.55, 2.0);
    }
    if (this.selectedTarget) {
      this.drawTargetHighlight(hg, this.selectedTarget, 0xe5a638, 0.1, 0xe5a638, 0.72, 2.4);
    }
  }

  private drawTargetHighlight(
    g: Phaser.GameObjects.Graphics,
    target: CustomizationTarget,
    fillHex: number,
    fillAlpha: number,
    strokeHex: number,
    strokeAlpha: number,
    lineWidth: number,
  ): void {
    const ox = this.offsetX;
    if (target.kind === 'surface') {
      const region = SURFACE_REGIONS_BY_TYPE[target.surface];
      g.fillStyle(fillHex, fillAlpha);
      g.lineStyle(lineWidth, strokeHex, strokeAlpha);
      // For walls, highlight the left and right dining walls only so the upper beam line never cuts through pendants
      const polys =
        target.surface === 'wall'
          ? region.polygons.slice(0, 2)
          : region.polygons;
      for (const poly of polys) {
        const pts = poly.map((p) => new Phaser.Math.Vector2(ox + p.x, p.y));
        g.fillPoints(pts, true);
        g.strokePoints(pts, true, true);
      }
      return;
    }

    const anchor = getAnchorById(target.anchorId);
    if (!anchor) return;
    const pos = resolveAnchorWorldPosition(anchor);
    const cx = ox + pos.x;
    const cy = pos.y + anchor.hitOffsetY;
    const w = anchor.hitWidth;
    const h = anchor.hitHeight;
    g.fillStyle(fillHex, fillAlpha);
    g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);
    g.lineStyle(lineWidth, strokeHex, strokeAlpha);
    g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);
  }
}
