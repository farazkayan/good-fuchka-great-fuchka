import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../constants';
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
import {
  isWebGLAvailable,
  ProductionRestaurant3DRenderer,
} from '../renderer3d/ProductionRestaurant3DRenderer';
import {
  buildProduction3DSnapshot,
  type ProductionRendererMode,
} from '../renderer3d/productionStateAdapter';
import type { DecorationCategory, DecorationId } from '../shop/shopTypes';
import { uiSound } from '../utils/audio';
import { syncDomGameState } from '../utils/domState';

const THREE_COUNTER_OVERLAY_TEXTURE_KEY = 'restaurant_3d_counter_fg_overlay';

export interface RestaurantBackdropInitialState {
  readonly layout: RestaurantLayoutData;
  readonly exterior: ExteriorBackdropSelection;
  readonly equippedInterior?: DecorationId;
}

function shouldForceLegacy2DRenderer(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('renderer') === '2d';
}

/**
 * Production Maple Row restaurant interior controller.
 *
 * Normal production rendering path:
 *   - Real Three.js Hybrid 2.5D/3D Renderer (`ProductionRestaurant3DRenderer`)
 *     mounted behind Phaser's transparent canvas (`#restaurant-3d-layer`, z-index 1)
 *     for walls, floor, architectural timber, window bays, exterior Maple Row plates,
 *     physical lighting, and all 30+ dynamic customizable props.
 *   - Foreground 3D service counter rendered via Three.js Pass 1 onto a Phaser
 *     `CanvasTexture` at `depth = RENDER_BANDS.COUNTER_WORKTOP_BASE (30)` so
 *     customers (`depth = 20`) stand cleanly BEHIND the real 3D counter while
 *     interactive counter props (POS register, tip jar, spice caddy at depth 32),
 *     served plates (depth 35), dialogue bubbles, HUD, and Decoration Mode
 *     highlights (depth 47–48) render crisply ABOVE it.
 *   - Atomic readiness cover (`depth = 46`): prevents any legacy 2D flash or
 *     half-loaded textures until Three.js completes its first dual-pass frame.
 *
 * Deliberate Fallback Path:
 *   - Only if WebGL is unavailable, context is fatally lost, or `?renderer=2d`
 *     is explicitly requested, activates the legacy 2D Phaser `SurfaceCompositor`
 *     room renderer cleanly.
 */
export class RestaurantBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly onMyPadClick?: () => void;
  private readonly assetLoader: RestaurantAssetLoader;
  private readonly surfaceCompositor: SurfaceCompositor;
  private readonly shadowRenderer: ShadowRenderer;

  private rendererMode: ProductionRendererMode = 'threejs';
  private renderer3D: ProductionRestaurant3DRenderer | null = null;
  private counter3DCanvasTexture: Phaser.Textures.CanvasTexture | null = null;
  private counter3DImage: Phaser.GameObjects.Image | null = null;
  private readinessCover: Phaser.GameObjects.Rectangle | null = null;
  private stageResizeObserver: ResizeObserver | null = null;
  private destroyed = false;

  // Legacy 2D fallback layers (ONLY built if WebGL is unavailable or fails!)
  private legacyLayersBuilt = false;
  private exteriorImage?: Phaser.GameObjects.Image;
  private glassSheenImage?: Phaser.GameObjects.Image;
  private shellImage?: Phaser.GameObjects.Image;
  private wallOverlayImage?: Phaser.GameObjects.Image;
  private floorOverlayImage?: Phaser.GameObjects.Image;
  private counterCabinetImage?: Phaser.GameObjects.Image;
  private counterCabinetOverlay?: Phaser.GameObjects.Image;
  private counterSlabImage?: Phaser.GameObjects.Image;
  private counterFinishOverlay?: Phaser.GameObjects.Image;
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
  private currentLayout: RestaurantLayoutData;
  private currentExterior: ExteriorBackdropSelection;
  private currentEquippedInterior: string;
  private selectedTarget: CustomizationTarget | null = null;
  private hoveredTarget: CustomizationTarget | null = null;
  private activeCategory: CustomizationCategoryId | null = null;
  private onTargetSelected?: (target: CustomizationTarget) => void;
  private decorHighlightGraphics!: Phaser.GameObjects.Graphics;
  private decorMarkersGraphics!: Phaser.GameObjects.Graphics;
  private renderGeneration = 0;

  private boundScaleResize?: () => void;

  public constructor(
    scene: Phaser.Scene,
    offsetX = 0,
    onMyPadClick?: () => void,
    initialState?: RestaurantBackdropInitialState,
  ) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.onMyPadClick = onMyPadClick;
    this.assetLoader = new RestaurantAssetLoader(scene);
    this.surfaceCompositor = new SurfaceCompositor(scene, this.assetLoader);
    this.shadowRenderer = new ShadowRenderer(scene);

    this.currentLayout = initialState?.layout ?? createDefaultRestaurantLayout();
    this.currentExterior =
      initialState?.exterior ?? resolveExteriorBackdrop(1, 720, false);
    this.currentEquippedInterior = initialState?.equippedInterior ?? 'default';

    this.buildLegacyCounterRunners();
    this.buildForegroundCounterProps();
    this.buildDecorationOverlayGraphics();
    this.bindDecorationPointerHandlers();

    this.initRenderer();
  }

  public isThreeJsActive(): boolean {
    return this.rendererMode === 'threejs' && this.renderer3D !== null;
  }

  public getRendererMode(): ProductionRendererMode {
    return this.rendererMode;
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

  private initRenderer(): void {
    const stageEl =
      typeof document !== 'undefined'
        ? document.getElementById('phaser-stage')
        : null;
    const canUseThree =
      !shouldForceLegacy2DRenderer() &&
      stageEl !== null &&
      isWebGLAvailable();

    if (!canUseThree) {
      this.activateLegacy2DFallback(
        shouldForceLegacy2DRenderer() ? 'forced_2d_query' : 'webgl_unavailable',
      );
      return;
    }

    this.rendererMode = 'threejs';
    syncDomGameState({ renderer: 'threejs', rendererReady: false });

    // Opaque neutral readiness cover prevents any legacy 2D flash or partial pop-in
    // until Three.js completes initial textures/materials/props and renders Frame 1.
    this.readinessCover = this.scene.add
      .rectangle(
        this.offsetX + GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x21150f,
        1,
      )
      .setDepth(46);

    // Phaser CanvasTexture receiving Pass 1's transparent 3D foreground counter at depth 30
    if (this.scene.textures.exists(THREE_COUNTER_OVERLAY_TEXTURE_KEY)) {
      this.scene.textures.remove(THREE_COUNTER_OVERLAY_TEXTURE_KEY);
    }
    this.counter3DCanvasTexture = this.scene.textures.createCanvas(
      THREE_COUNTER_OVERLAY_TEXTURE_KEY,
      GAME_WIDTH,
      GAME_HEIGHT,
    );
    this.counter3DImage = this.scene.add
      .image(this.offsetX, 0, THREE_COUNTER_OVERLAY_TEXTURE_KEY)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(RENDER_BANDS.COUNTER_WORKTOP_BASE);

    try {
      this.renderer3D = new ProductionRestaurant3DRenderer({
        stageContainer: stageEl,
        onCounterOverlayUpdated: (sourceCanvas) => {
          this.updateCounter3DOverlay(sourceCanvas);
        },
        onReady: () => {
          if (this.destroyed) return;
          syncDomGameState({ renderer: 'threejs', rendererReady: true });
          this.revealReadyScene();
        },
        onFallbackRequired: (reason) => {
          if (this.destroyed) return;
          this.activateLegacy2DFallback(reason);
        },
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      this.activateLegacy2DFallback(reason);
      return;
    }

    // Align Three.js viewport with Phaser canvas immediately & on every resize
    this.syncCameraViewport(this.scene.cameras.main?.scrollX ?? 0);

    this.boundScaleResize = () => {
      if (this.destroyed) return;
      this.syncCameraViewport(this.scene.cameras.main?.scrollX ?? 0);
    };
    this.scene.scale.on('resize', this.boundScaleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.stageResizeObserver = new ResizeObserver(() => {
        if (this.destroyed) return;
        this.syncCameraViewport(this.scene.cameras.main?.scrollX ?? 0);
      });
      this.stageResizeObserver.observe(stageEl);
    }

    const initialSnapshot = buildProduction3DSnapshot(
      this.currentLayout,
      this.currentExterior,
      this.currentEquippedInterior,
    );
    void this.renderer3D.init(initialSnapshot);
  }

  private updateCounter3DOverlay(sourceCanvas: HTMLCanvasElement): void {
    if (this.destroyed || !this.counter3DCanvasTexture) return;
    const ctx = this.counter3DCanvasTexture.getContext();
    if (!ctx) return;
    ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, GAME_WIDTH, GAME_HEIGHT);
    this.counter3DCanvasTexture.refresh();
  }

  private revealReadyScene(): void {
    if (!this.readinessCover || !this.readinessCover.active) return;
    const cover = this.readinessCover;
    this.readinessCover = null;
    if (this.reducedMotion) {
      cover.destroy();
      return;
    }
    this.scene.tweens.add({
      targets: cover,
      alpha: 0,
      duration: 170,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (cover.active) cover.destroy();
      },
    });
  }

  private activateLegacy2DFallback(reason: string): void {
    if (this.destroyed) return;
    if (reason !== 'forced_2d_query') {
      console.warn(
        `[RestaurantBackdrop] Activating legacy 2D fallback renderer (${reason}).`,
      );
    }

    if (this.renderer3D) {
      this.renderer3D.dispose();
      this.renderer3D = null;
    }
    if (this.counter3DImage) {
      this.counter3DImage.destroy();
      this.counter3DImage = null;
    }
    if (this.scene.textures.exists(THREE_COUNTER_OVERLAY_TEXTURE_KEY)) {
      this.scene.textures.remove(THREE_COUNTER_OVERLAY_TEXTURE_KEY);
      this.counter3DCanvasTexture = null;
    }

    this.rendererMode = 'legacy_2d';
    syncDomGameState({ renderer: 'legacy_2d', rendererReady: false });

    if (!this.legacyLayersBuilt) {
      this.buildLegacyArchitecturalLayers();
    }
    void this.applyLegacy2DLayout(this.currentLayout, this.currentExterior).then(
      () => {
        if (this.destroyed) return;
        syncDomGameState({ renderer: 'legacy_2d', rendererReady: true });
        this.revealReadyScene();
      },
    );
  }

  public syncCameraViewport(cameraScrollX: number): void {
    if (this.destroyed || !this.renderer3D) return;
    const phaserCanvas = this.scene.game.canvas;
    if (!phaserCanvas) return;
    const rect = phaserCanvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    this.renderer3D.syncViewport(
      {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
      cameraScrollX,
    );
  }

  public setRendererPaused(paused: boolean): void {
    this.renderer3D?.setPaused(paused);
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

    if (this.currentEquippedInterior !== equipped.interior) {
      this.currentEquippedInterior = equipped.interior;
      if (this.renderer3D) {
        const snapshot = buildProduction3DSnapshot(
          this.currentLayout,
          this.currentExterior,
          this.currentEquippedInterior,
        );
        void this.renderer3D.syncSnapshot(snapshot);
      }
    }
  }

  public async applyCustomizationLayout(
    layout: RestaurantLayoutData,
    exterior: ExteriorBackdropSelection,
  ): Promise<void> {
    this.currentLayout = layout;
    this.currentExterior = exterior;

    this.updateCounterPropShadowsForTime(exterior.timeOfDay);

    if (this.rendererMode === 'threejs' && this.renderer3D) {
      const snapshot = buildProduction3DSnapshot(
        layout,
        exterior,
        this.currentEquippedInterior,
      );
      await this.renderer3D.syncSnapshot(snapshot);
      this.redrawDecorationHighlights();
      return;
    }

    await this.applyLegacy2DLayout(layout, exterior);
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

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.boundScaleResize) {
      this.scene.scale.off('resize', this.boundScaleResize);
      this.boundScaleResize = undefined;
    }
    if (this.stageResizeObserver) {
      this.stageResizeObserver.disconnect();
      this.stageResizeObserver = null;
    }
    if (this.renderer3D) {
      this.renderer3D.dispose();
      this.renderer3D = null;
    }
    if (this.readinessCover && this.readinessCover.active) {
      this.readinessCover.destroy();
      this.readinessCover = null;
    }
    if (this.counter3DImage && this.counter3DImage.active) {
      this.counter3DImage.destroy();
      this.counter3DImage = null;
    }
    if (this.scene.textures?.exists(THREE_COUNTER_OVERLAY_TEXTURE_KEY)) {
      this.scene.textures.remove(THREE_COUNTER_OVERLAY_TEXTURE_KEY);
      this.counter3DCanvasTexture = null;
    }
    for (const tw of this.lampGlowTweens) {
      tw.stop();
    }
    this.lampGlowTweens = [];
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

  private buildForegroundCounterProps(): void {
    const ox = this.offsetX;

    // Grounded contact shadows beneath interactive foreground counter props
    const counterPropShadowDefs: readonly { x: number; y: number; width: number }[] = [
      { x: ox + 106, y: 632, width: 146 },
      { x: ox + 416, y: 626, width: 68 },
      { x: ox + 1172, y: 624, width: 136 },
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
      .image(ox + 106, 636, ASSET_KEYS.COUNTER_POS_REGISTER)
      .setOrigin(0.5, 1)
      .setScale(0.41)
      .setDepth(RENDER_BANDS.COUNTER_PROPS);

    this.tipJarSprite = this.scene.add
      .image(ox + 416, 630, ASSET_KEYS.COUNTER_TIP_JAR)
      .setOrigin(0.5, 1)
      .setScale(this.tipJarBaseScale)
      .setDepth(RENDER_BANDS.COUNTER_PROPS);

    const spiceCaddy = this.scene.add
      .image(ox + 1172, 628, ASSET_KEYS.COUNTER_SPICE_CADDY)
      .setOrigin(0.5, 1)
      .setScale(0.39)
      .setDepth(RENDER_BANDS.COUNTER_PROPS);

    this.counterPropSprites.push(posRegister, this.tipJarSprite, spiceCaddy);

    const interactiveProps: readonly {
      sprite: Phaser.GameObjects.Image;
      getBaseScale: () => number;
      wiggleAngle: number;
    }[] = [
      { sprite: posRegister, getBaseScale: () => 0.41, wiggleAngle: 0 },
      {
        sprite: this.tipJarSprite,
        getBaseScale: () => this.tipJarBaseScale,
        wiggleAngle: 4,
      },
      { sprite: spiceCaddy, getBaseScale: () => 0.39, wiggleAngle: -2.5 },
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

  private updateCounterPropShadowsForTime(timeOfDay: ExteriorTimeOfDay): void {
    const shadowBand = resolveShadowTimeBand(timeOfDay);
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
  }

  // =========================================================================
  // LEGACY 2D FALLBACK RENDERER (ONLY used if WebGL is unavailable or fails)
  // =========================================================================

  private buildLegacyArchitecturalLayers(): void {
    this.legacyLayersBuilt = true;
    const ox = this.offsetX;

    this.exteriorImage = this.scene.add
      .image(ox, SHELL_OFFSET_Y, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
      .setVisible(false)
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

    this.counterSlabImage = this.scene.add
      .image(ox, COUNTER_SLAB_TOP_Y, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.COUNTER_WORKTOP_BASE);

    this.counterFinishOverlay = this.scene.add
      .image(ox, COUNTER_SLAB_TOP_Y, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
      .setVisible(false)
      .setDepth(RENDER_BANDS.COUNTER_WORKTOP_FINISH);
  }

  private async applyLegacy2DLayout(
    layout: RestaurantLayoutData,
    exterior: ExteriorBackdropSelection,
  ): Promise<void> {
    const gen = ++this.renderGeneration;

    await Promise.all([
      this.assetLoader.ensureStructuralAssets(),
      this.assetLoader.ensureExteriorLoaded(exterior),
      this.assetLoader.ensureLayoutAssets(layout),
    ]);

    if (
      this.destroyed ||
      gen !== this.renderGeneration ||
      !this.scene.sys ||
      !this.scene.sys.isActive()
    ) {
      return;
    }

    this.applyLegacyStructuralTextures(exterior);
    this.applyLegacySurfaceComposites(layout);
    this.applyLegacyAnchorSprites(layout);
    this.redrawDecorationHighlights();
  }

  private applyLegacyStructuralTextures(exterior: ExteriorBackdropSelection): void {
    if (this.exteriorImage && this.scene.textures.exists(exterior.textureKey)) {
      this.exteriorImage
        .setTexture(exterior.textureKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }

    if (
      this.glassSheenImage &&
      this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.GLASS_SHEEN)
    ) {
      this.glassSheenImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.GLASS_SHEEN)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setAlpha(this.resolveGlassSheenAlpha(exterior.timeOfDay))
        .setVisible(true);
    }

    if (this.shellImage && this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.SHELL)) {
      this.shellImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.SHELL)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }

    if (
      this.counterCabinetImage &&
      this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)
    ) {
      this.counterCabinetImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)
        .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
        .setVisible(true);
    }

    if (
      this.counterSlabImage &&
      this.scene.textures.exists(STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT)
    ) {
      this.counterSlabImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT)
        .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
        .setVisible(true);
    }
  }

  private applyLegacySurfaceComposites(layout: RestaurantLayoutData): void {
    const wallKey = this.surfaceCompositor.getOrCreateWallComposite(
      layout.surfaces.wall,
    );
    if (this.wallOverlayImage) {
      if (wallKey && this.scene.textures.exists(wallKey)) {
        this.wallOverlayImage
          .setTexture(wallKey)
          .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
          .setVisible(true);
      } else {
        this.wallOverlayImage.setVisible(false);
      }
    }

    const floorKey = this.surfaceCompositor.getOrCreateFloorComposite(
      layout.surfaces.floor,
    );
    if (this.floorOverlayImage) {
      if (floorKey && this.scene.textures.exists(floorKey)) {
        this.floorOverlayImage
          .setTexture(floorKey)
          .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
          .setVisible(true);
      } else {
        this.floorOverlayImage.setVisible(false);
      }
    }

    const counterKey = this.surfaceCompositor.getOrCreateCounterComposite(
      layout.surfaces.counter,
    );
    if (this.counterFinishOverlay) {
      if (counterKey && this.scene.textures.exists(counterKey)) {
        this.counterFinishOverlay
          .setTexture(counterKey)
          .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
          .setVisible(true);
      } else {
        this.counterFinishOverlay.setVisible(false);
      }
    }

    const cabinetKey = this.surfaceCompositor.getOrCreateCounterCabinetComposite(
      layout.surfaces.counter,
    );
    if (this.counterCabinetOverlay) {
      if (cabinetKey && this.scene.textures.exists(cabinetKey)) {
        this.counterCabinetOverlay
          .setTexture(cabinetKey)
          .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
          .setVisible(true);
      } else {
        this.counterCabinetOverlay.setVisible(false);
      }
    }
  }

  private applyLegacyAnchorSprites(layout: RestaurantLayoutData): void {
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

  // =========================================================================
  // DECORATION MODE INTERACTIVE OVERLAY & POINTER HIT TESTING
  // =========================================================================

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
      this.destroy();
    });
  }

  private redrawDecorationHighlights(): void {
    if (!this.isDecorating) return;
    const hg = this.decorHighlightGraphics;
    const mg = this.decorMarkersGraphics;
    const ox = this.offsetX;
    hg.clear();
    mg.clear();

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
