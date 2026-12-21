import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, GAME_WIDTH } from '../constants';
import {
  getItemTextureKey,
  RestaurantAssetLoader,
  STRUCTURAL_TEXTURE_KEYS,
} from '../customization/RestaurantAssetLoader';
import {
  ShadowRenderer,
  resolveShadowTimeBand,
  type ExtendedShadowKind,
  type ShadowTimeBand,
} from '../customization/ShadowRenderer';
import { SurfaceCompositor } from '../customization/SurfaceCompositor';
import { createDefaultRestaurantLayout } from '../customization/customizationManager';
import type {
  AnchorDef,
  CustomizationCategoryId,
  CustomizationItemDef,
  CustomizationTarget,
  RestaurantLayoutData,
  ShadowFootprintKind,
} from '../customization/customizationTypes';
import {
  resolveExteriorBackdrop,
  type ExteriorBackdropSelection,
  type ExteriorTimeOfDay,
} from '../customization/exteriorResolver';
import { RENDER_BANDS } from '../customization/renderBands';
import {
  computeAnchorRenderDepth,
  COUNTER_CABINET_HEIGHT,
  COUNTER_CABINET_TOP_Y,
  COUNTER_SLAB_HEIGHT,
  COUNTER_SLAB_TOP_Y,
  findCustomizationTargetAtPoint,
  getAnchorById,
  isAnchorActiveInLayout,
  isWindowBayAnchorId,
  resolveAnchorWorldPosition,
  RESTAURANT_ANCHORS,
  SHELL_LOGICAL_HEIGHT,
  SHELL_LOGICAL_WIDTH,
  SHELL_OFFSET_Y,
  SURFACE_REGIONS_BY_TYPE,
  WINDOW_BAY_ANCHOR_IDS,
  WINDOW_BAY_RECT_BY_ANCHOR_ID,
} from '../customization/restaurantAnchors';
import { getCatalogItemById } from '../customization/restaurantCatalog';
import type { DecorationCategory, DecorationId } from '../shop/shopTypes';
import { uiSound } from '../utils/audio';

/**
 * Renders the live Maple Row Bengali fuchka café interior in cleanly separated
 * depth layers powered by the Task 017 v2 visual rebuild:
 *   - Depth 1:     Dynamic Maple Row exterior (16 season × time-of-day plates)
 *   - Depth 2:     Translucent window glass sheen overlay
 *   - Depth 3:     Approved `interior_shell_master.png` architectural shell
 *   - Depth 4:     Masked watercolor-preserving wall finish composite
 *   - Depth 5:     Bilinear perspective-projected masked floor finish composite
 *   - Depth 6–15:  Y-sorted dining room furniture (3 staggered table groups + 6 chairs),
 *                  rugs, window treatments (fitted per mount style), wall decor, sconces,
 *                  benches, parented tabletops, plants, ceiling pendants + light pools, garlands
 *   - Depth 16:    Subtle golden-hour/dusk tint (owned by CounterView)
 *   - Depth 20:    CustomerSprite (hidden during live decoration mode)
 *   - Depth 29.5:  Illustrated watercolor wood cabinet front panelling (ZERO flat vector boxes)
 *   - Depth 30:    Full-width continuous foreground oak counter slab + masked finish composite
 *   - Depth 31–32: Crisp grounded foreground counter props (POS register, tip jar, spice caddy)
 *   - Depth 47–48: Restrained Decoration Mode interactive highlights & anchor pins
 */
export class RestaurantBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly onMyPadClick?: () => void;
  private readonly assetLoader: RestaurantAssetLoader;
  private readonly surfaceCompositor: SurfaceCompositor;
  private readonly shadowRenderer: ShadowRenderer;

  private exteriorImage!: Phaser.GameObjects.Image;
  private glassSheenImage!: Phaser.GameObjects.Image;
  private shellImage!: Phaser.GameObjects.Image;
  private wallOverlayImage!: Phaser.GameObjects.Image;
  private floorOverlayImage!: Phaser.GameObjects.Image;
  private counterCabinetImage!: Phaser.GameObjects.Image;
  private counterCabinetOverlay!: Phaser.GameObjects.Image;
  private counterSlabImage!: Phaser.GameObjects.Image;
  private counterFinishOverlay!: Phaser.GameObjects.Image;

  private readonly anchorSprites = new Map<string, Phaser.GameObjects.Image>();
  private readonly anchorShadows = new Map<string, Phaser.GameObjects.Image>();
  private readonly anchorGlows = new Map<string, Phaser.GameObjects.Graphics>();

  private tipJarSprite!: Phaser.GameObjects.Image;
  private tipJarBaseScale = 0.4;
  private readonly counterPropSprites: Phaser.GameObjects.Image[] = [];
  private readonly counterPropShadowSpecs: {
    readonly sprite: Phaser.GameObjects.Image;
    readonly width: number;
  }[] = [];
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
    this.shadowRenderer = new ShadowRenderer(scene);

    this.buildArchitecturalLayers();
    this.buildLegacyCounterRunners();
    this.buildForegroundCounterAndProps();
    this.buildDecorationOverlayGraphics();
    this.bindDecorationPointerHandlers();

    void this.applyCustomizationLayout(this.currentLayout, this.currentExterior);
  }

  public getAssetLoader(): RestaurantAssetLoader {
    return this.assetLoader;
  }

  public getSurfaceCompositor(): SurfaceCompositor {
    return this.surfaceCompositor;
  }

  public getShadowRenderer(): ShadowRenderer {
    return this.shadowRenderer;
  }

  public setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) {
      return;
    }
    this.reducedMotion = reduced;
    this.refreshLightGlowTweens();
  }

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
    const coinY = this.tipJarSprite.y - 54;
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
    this.tipJarBaseScale = useBrassTipPot ? 0.44 : 0.38;
    if (this.tipJarSprite.texture.key !== nextTipKey) {
      this.tipJarSprite.setTexture(nextTipKey);
    }
    this.tipJarSprite.setScale(this.tipJarBaseScale);
  }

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

    // Keep foreground counter props crisp & grounded (never ghostly translucent smudges!);
    // disable their gameplay pointer handlers while decorating so clicking anywhere on the
    // counter cleanly selects the counter finish.
    for (const prop of this.counterPropSprites) {
      prop.setAlpha(1);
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

    this.exteriorImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setDepth(RENDER_BANDS.EXTERIOR_PLATE);

    this.glassSheenImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setAlpha(0.6)
      .setVisible(false)
      .setDepth(RENDER_BANDS.WINDOW_GLASS_REFLECTION);

    this.shellImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.ARCHITECTURAL_SHELL);

    this.wallOverlayImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.WALL_MATERIAL);

    this.floorOverlayImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.FLOOR_MATERIAL);
  }

  private buildLegacyCounterRunners(): void {
    const ox = this.offsetX;
    const runnerX = ox + 474;
    const runnerY = COUNTER_SLAB_TOP_Y + 18;
    const runnerW = 460;
    const runnerH = 48;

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

    // Watercolor-illustrated front cabinet panelling (derived from interior_shell_master wainscoting)
    this.counterCabinetImage = this.scene.add
      .image(ox, COUNTER_CABINET_TOP_Y, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.COUNTER_CABINET_BASE);

    this.counterCabinetOverlay = this.scene.add
      .image(ox, COUNTER_CABINET_TOP_Y, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.COUNTER_CABINET_FINISH);

    // Full-width edge-to-edge continuous oak worktop slab (0..1280, y=566..670)
    this.counterSlabImage = this.scene.add
      .image(ox, COUNTER_SLAB_TOP_Y, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
      .setDepth(RENDER_BANDS.COUNTER_WORKTOP_BASE);

    // Masked alternative counter worktop finish composite
    this.counterFinishOverlay = this.scene.add
      .image(ox, COUNTER_SLAB_TOP_Y, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.COUNTER_WORKTOP_FINISH);

    // Cached watercolor contact + directional shadows grounding foreground props cleanly on worktop
    const counterPropShadowDefs: readonly { x: number; y: number; width: number }[] = [
      { x: ox + 106, y: 650, width: 152 },
      { x: ox + 416, y: 644, width: 72 },
      { x: ox + 1172, y: 642, width: 144 },
    ];
    const initialBand = resolveShadowTimeBand(this.currentExterior.timeOfDay);
    for (const def of counterPropShadowDefs) {
      const entry = this.shadowRenderer.getOrCreateShadow(
        'counter_prop',
        def.width,
        initialBand,
      );
      if (entry) {
        const shadowSprite = this.scene.add
          .image(def.x, def.y, entry.textureKey)
          .setOrigin(entry.originX, entry.originY)
          .setDepth(RENDER_BANDS.COUNTER_RUNNERS_AND_SHADOWS + 0.1);
        this.counterPropShadowSpecs.push({ sprite: shadowSprite, width: def.width });
      }
    }

    const posRegister = this.scene.add
      .image(ox + 106, 654, ASSET_KEYS.COUNTER_POS_REGISTER)
      .setOrigin(0.5, 1)
      .setScale(0.43)
      .setDepth(RENDER_BANDS.COUNTER_PROPS);

    this.tipJarSprite = this.scene.add
      .image(ox + 416, 648, ASSET_KEYS.COUNTER_TIP_JAR)
      .setOrigin(0.5, 1)
      .setScale(this.tipJarBaseScale)
      .setDepth(RENDER_BANDS.COUNTER_PROPS);

    const spiceCaddy = this.scene.add
      .image(ox + 1172, 646, ASSET_KEYS.COUNTER_SPICE_CADDY)
      .setOrigin(0.5, 1)
      .setScale(0.41)
      .setDepth(RENDER_BANDS.COUNTER_PROPS);

    this.counterPropSprites.push(posRegister, this.tipJarSprite, spiceCaddy);

    const interactiveProps: readonly {
      sprite: Phaser.GameObjects.Image;
      getBaseScale: () => number;
      wiggleAngle: number;
    }[] = [
      { sprite: posRegister, getBaseScale: () => 0.43, wiggleAngle: 0 },
      {
        sprite: this.tipJarSprite,
        getBaseScale: () => this.tipJarBaseScale,
        wiggleAngle: 4,
      },
      { sprite: spiceCaddy, getBaseScale: () => 0.41, wiggleAngle: -2.5 },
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
        .setAlpha(this.resolveGlassSheenAlpha(exterior.timeOfDay))
        .setVisible(true);
    }

    // Update cached counter prop shadows when switching between daylight and evening
    const shadowBand = resolveShadowTimeBand(exterior.timeOfDay);
    for (const item of this.counterPropShadowSpecs) {
      const entry = this.shadowRenderer.getOrCreateShadow(
        'counter_prop',
        item.width,
        shadowBand,
      );
      if (entry && item.sprite.texture.key !== entry.textureKey) {
        item.sprite
          .setTexture(entry.textureKey)
          .setOrigin(entry.originX, entry.originY);
      }
    }

    if (this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.SHELL)) {
      this.shellImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.SHELL)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }

    if (this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)) {
      this.counterCabinetImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)
        .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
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

    // 2. Bilinear Perspective-Projected Masked Floor Finish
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

    // 3. Full-Width Counter Slab Finish + Watercolor-Glazed Cabinet Panelling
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

    const cabinetKey = this.surfaceCompositor.getOrCreateCounterCabinetComposite(
      layout.surfaces.counter,
    );
    if (cabinetKey && this.scene.textures.exists(cabinetKey)) {
      this.counterCabinetOverlay
        .setTexture(cabinetKey)
        .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
        .setVisible(true);
    } else {
      this.counterCabinetOverlay.setVisible(false);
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
      const renderDepth = computeAnchorRenderDepth(anchor);

      let sprite = existingSprite;
      if (!sprite) {
        sprite = this.scene.add.image(ox + pos.x, pos.y, texKey);
        this.anchorSprites.set(anchor.id, sprite);
      } else if (sprite.texture.key !== texKey) {
        sprite.setTexture(texKey);
      }

      // Special architectural fitting for window treatments per mount style
      if (isWindowBayAnchorId(anchor.id) && item.windowMountStyle) {
        this.fitWindowTreatmentSprite(sprite, anchor, item);
        sprite.setDepth(renderDepth).setVisible(true);
        existingShadow?.setVisible(false);
        existingGlow?.setVisible(false);
        continue;
      }

      const worldX = ox + pos.x;
      const worldY = pos.y + (item.offsetY ?? 0);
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
        .setDepth(renderDepth)
        .setVisible(true);

      // Cached watercolor contact + directional floor shadow
      const shadowKind = this.resolveShadowKind(anchor, item);
      if (shadowKind !== 'none') {
        const timeBand: ShadowTimeBand = resolveShadowTimeBand(
          this.currentExterior.timeOfDay,
        );
        const shadowEntry = this.shadowRenderer.getOrCreateShadow(
          shadowKind as ExtendedShadowKind,
          sprite.displayWidth,
          timeBand,
        );
        if (shadowEntry) {
          let shadow = existingShadow;
          if (!shadow) {
            shadow = this.scene.add.image(worldX, worldY, shadowEntry.textureKey);
            this.anchorShadows.set(anchor.id, shadow);
          } else if (shadow.texture.key !== shadowEntry.textureKey) {
            shadow.setTexture(shadowEntry.textureKey);
          }
          shadow
            .setPosition(worldX, worldY - 1)
            .setOrigin(shadowEntry.originX, shadowEntry.originY)
            .setDepth(renderDepth + RENDER_BANDS.FLOOR_SHADOW_DEPTH_OFFSET)
            .setVisible(true);
        } else {
          existingShadow?.setVisible(false);
        }
      } else {
        existingShadow?.setVisible(false);
      }

      // Subtle warm glow pool beneath equipped ceiling pendants & wall sconces
      // (calibrated softly for daylight and slightly warmer at dusk/night)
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
            ? worldY + sprite.displayHeight * 0.84
            : worldY;
        const rOuter = anchor.category === 'ceiling_lights' ? 56 : 36;
        const rInner = anchor.category === 'ceiling_lights' ? 25 : 17;
        const glowIntensity = this.resolveFixtureGlowAlpha(
          this.currentExterior.timeOfDay,
        );
        glow.clear();
        glow.fillStyle(COLORS.LANTERN_GLOW, glowIntensity);
        glow.fillCircle(worldX, glowY, rOuter);
        glow.fillStyle(COLORS.LANTERN_GLOW, glowIntensity * 0.85);
        glow.fillCircle(worldX, glowY, rInner);
        glow.setDepth(renderDepth - 0.1).setVisible(true);
      } else {
        existingGlow?.setVisible(false);
      }
    }

    this.refreshLightGlowTweens();
  }

  /**
   * Fits window treatments accurately inside their measured window bay opening:
   * - `full_drapes`: rod sits cleanly at window head, parted panels hang to sill
   * - `cafe_half`: lower half-curtains sit across lower ~56% of bay keeping transom & view clear
   * - `roman_blind`: woven shade mounts at window head, hanging cleanly over upper ~46%
   */
  private fitWindowTreatmentSprite(
    sprite: Phaser.GameObjects.Image,
    anchor: AnchorDef,
    item: CustomizationItemDef,
  ): void {
    if (!isWindowBayAnchorId(anchor.id)) return;
    const bay = WINDOW_BAY_RECT_BY_ANCHOR_ID[anchor.id];
    const cx = this.offsetX + bay.x + bay.width / 2;

    sprite.setAngle(0).setFlipX(false);

    if (item.windowMountStyle === 'full_drapes') {
      sprite
        .setOrigin(0.5, 0)
        .setPosition(cx, bay.y - 2)
        .setDisplaySize(bay.width + 16, bay.height + 6);
      return;
    }

    if (item.windowMountStyle === 'cafe_half') {
      const targetH = Math.round(bay.height * 0.56);
      sprite
        .setOrigin(0.5, 1)
        .setPosition(cx, bay.y + bay.height + 2)
        .setDisplaySize(bay.width + 8, targetH);
      return;
    }

    // roman_blind
    const blindH = Math.round(bay.height * 0.46);
    sprite
      .setOrigin(0.5, 0)
      .setPosition(cx, bay.y + 1)
      .setDisplaySize(bay.width + 4, blindH);
  }

  private resolveShadowKind(
    anchor: AnchorDef,
    item: CustomizationItemDef,
  ): ShadowFootprintKind {
    if (item.shadowKind) return item.shadowKind;
    if (anchor.category === 'tables') return 'table_round';
    if (anchor.category === 'chairs') return 'chair';
    if (anchor.category === 'benches') return 'bench';
    if (anchor.category === 'plants') return 'plant';
    return 'none';
  }

  private resolveGlassSheenAlpha(timeOfDay: ExteriorTimeOfDay): number {
    if (timeOfDay === 'midday') return 0.62;
    if (timeOfDay === 'golden_hour') return 0.54;
    if (timeOfDay === 'blue_hour') return 0.36;
    return 0.24;
  }

  private resolveFixtureGlowAlpha(timeOfDay: ExteriorTimeOfDay): number {
    if (timeOfDay === 'midday') return 0.1;
    if (timeOfDay === 'golden_hour') return 0.15;
    if (timeOfDay === 'blue_hour') return 0.2;
    return 0.23;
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
        alpha: 0.56,
        duration: 2400,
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
      .setDepth(RENDER_BANDS.DECORATION_HIGHLIGHTS)
      .setVisible(false);
    this.decorMarkersGraphics = this.scene.add
      .graphics()
      .setDepth(RENDER_BANDS.DECORATION_MARKERS)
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
      if (localX < 0 || localX > GAME_WIDTH || localY < 0 || localY > 720) {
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

    // 1. Calm, restrained anchor markers: only show pins for active category, selected, or hovered slot
    for (const anchor of RESTAURANT_ANCHORS) {
      if (!isAnchorActiveInLayout(anchor.id, this.currentLayout)) continue;
      const isOccupied = Boolean(this.currentLayout.anchors[anchor.id]);
      const isSelected =
        (this.selectedTarget?.kind === 'anchor' &&
          this.selectedTarget.anchorId === anchor.id) ||
        (this.selectedTarget?.kind === 'window_group' &&
          isWindowBayAnchorId(anchor.id));
      const isHovered =
        (this.hoveredTarget?.kind === 'anchor' &&
          this.hoveredTarget.anchorId === anchor.id) ||
        (this.hoveredTarget?.kind === 'window_group' &&
          isWindowBayAnchorId(anchor.id));
      const matchesCategory =
        this.activeCategory !== null &&
        anchor.allowedCategories.includes(
          this.activeCategory as typeof anchor.category,
        );

      if (matchesCategory || isSelected || isHovered) {
        const pos = resolveAnchorWorldPosition(anchor);
        const mx = ox + pos.x;
        const my = pos.y + anchor.hitOffsetY;
        const r = isSelected ? 11 : isHovered ? 10 : 8;

        mg.fillStyle(COLORS.PLUM_INK, 0.24);
        mg.fillCircle(mx, my + 2, r + 1);
        mg.fillStyle(
          isSelected ? 0xe5a638 : isHovered ? 0xfff0c8 : 0xfffbf2,
          isSelected ? 0.96 : 0.88,
        );
        mg.fillCircle(mx, my, r);
        mg.lineStyle(isSelected ? 2.4 : 1.8, COLORS.PLUM_INK, 0.9);
        mg.strokeCircle(mx, my, r);

        if (!isOccupied) {
          const arm = Math.max(3, Math.round(r * 0.42));
          mg.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
          mg.lineBetween(mx - arm, my, mx + arm, my);
          mg.lineBetween(mx, my - arm, mx, my + arm);
        } else {
          mg.fillStyle(isSelected ? COLORS.PLUM_INK : 0x1a6b48, 0.95);
          mg.fillCircle(mx, my, 3);
        }
      }
    }

    // 2. Restrained highlight outline on hovered & selected target
    if (
      this.hoveredTarget &&
      JSON.stringify(this.hoveredTarget) !== JSON.stringify(this.selectedTarget)
    ) {
      this.drawTargetHighlight(hg, this.hoveredTarget, 0xfff7e2, 0.08, 0xfff7e2, 0.55, 2.0);
    }
    if (this.selectedTarget) {
      this.drawTargetHighlight(hg, this.selectedTarget, 0xe5a638, 0.09, 0xe5a638, 0.72, 2.4);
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

    if (target.kind === 'window_group') {
      g.fillStyle(fillHex, fillAlpha);
      g.lineStyle(lineWidth, strokeHex, strokeAlpha);
      for (const bayId of WINDOW_BAY_ANCHOR_IDS) {
        const bay = WINDOW_BAY_RECT_BY_ANCHOR_ID[bayId];
        g.fillRoundedRect(ox + bay.x - 4, bay.y - 4, bay.width + 8, bay.height + 8, 10);
        g.strokeRoundedRect(ox + bay.x - 4, bay.y - 4, bay.width + 8, bay.height + 8, 10);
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
