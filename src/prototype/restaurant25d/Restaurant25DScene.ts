import Phaser from 'phaser';
import { ASSET_KEYS } from '../../game/assets/assetManifest';
import { FONTS, GAME_HEIGHT, GAME_WIDTH } from '../../game/constants';
import { getCustomerById } from '../../game/customers/customerRoster';
import {
  COUNTER_CUSTOMER_ANCHOR_X,
  COUNTER_CUSTOMER_ANCHOR_Y,
} from '../../game/customers/art/portraitTypes';
import {
  RestaurantAssetLoader,
  STRUCTURAL_TEXTURE_KEYS,
  getItemTextureKey,
} from '../../game/customization/RestaurantAssetLoader';
import {
  ShadowRenderer,
  resolveShadowTimeBand,
  type ShadowTimeBand,
} from '../../game/customization/ShadowRenderer';
import { SurfaceCompositor } from '../../game/customization/SurfaceCompositor';
import {
  resolveExteriorBackdrop,
  type ExteriorBackdropSelection,
} from '../../game/customization/exteriorResolver';
import {
  COUNTER_CABINET_HEIGHT,
  COUNTER_CABINET_TOP_Y,
  COUNTER_SLAB_HEIGHT,
  COUNTER_SLAB_TOP_Y,
  SHELL_LOGICAL_HEIGHT,
  SHELL_LOGICAL_WIDTH,
  SHELL_OFFSET_Y,
} from '../../game/customization/restaurantAnchors';
import {
  DEFAULT_SURFACE_ITEMS,
  getCatalogItemById,
} from '../../game/customization/restaurantCatalog';
import { DialogueBubble } from '../../game/ui/DialogueBubble';
import { CustomerSprite } from '../../game/views/CustomerSprite';
import {
  buildAtmosphereLightingRig,
  type AtmosphereLightingRig,
  type PrototypeAtmosphereMode,
} from './atmosphere25d';
import { summarizeFrameTimes, type FrameTimeSummary } from './benchmarkMetrics';
import { DebugAnchorsOverlay25D } from './debugOverlay25d';
import {
  RENDER_BAND_LIMITS_25D,
  computeFloorShadowDepth,
  computeFloorSortOrder,
} from './depthSorter25d';
import {
  LAYOUT_STORAGE_KEY_25D,
  REPRESENTATIVE_FLOOR_OBJECTS,
  clampToWalkableFloor,
  computeInteractionRect,
  computePerspectiveScaleAtY,
  parseFloorLayoutPositions,
  serializeFloorLayoutPositions,
  type FloorObjectRuntimeState,
  type FloorObjectSpec,
  type FloorPoint,
} from './floorModel25d';
import {
  computeFootContactWorldPoints,
  getGroundingProfile,
} from './furnitureMetadata25d';

export interface WallFinishChoice {
  readonly id: string;
  readonly label: string;
  readonly swatch: string;
}

export interface FloorFinishChoice {
  readonly id: string;
  readonly label: string;
  readonly swatch: string;
}

export interface CounterFinishChoice {
  readonly id: string;
  readonly label: string;
  readonly swatch: string;
}

export const WALL_FINISH_CHOICES: readonly WallFinishChoice[] = [
  { id: 'interior_wall_cream_plaster', label: 'Warm Cream Plaster', swatch: '#efe4cf' },
  { id: 'interior_wall_dusty_blue_beadboard', label: 'Dusty Blue Beadboard', swatch: '#8ea8ba' },
  { id: 'interior_wall_sage_botanical', label: 'Sage Botanical', swatch: '#b8c4ae' },
  { id: 'interior_wall_terracotta_floral', label: 'Terracotta Floral', swatch: '#c98a73' },
  { id: 'interior_wall_apricot_limewash', label: 'Apricot Limewash', swatch: '#e5be96' },
] as const;

export const FLOOR_FINISH_CHOICES: readonly FloorFinishChoice[] = [
  { id: 'interior_floor_checkered_sage', label: 'Checkered Sage Tile', swatch: '#b5c2af' },
  { id: 'interior_floor_terracotta_quarry', label: 'Terracotta Quarry', swatch: '#c47b59' },
  { id: 'interior_floor_honey_oak_herringbone', label: 'Honey Oak Parquet', swatch: '#c99c68' },
  { id: 'interior_floor_blue_encaustic', label: 'Indigo Encaustic', swatch: '#6d819c' },
  { id: 'interior_floor_charcoal_slate', label: 'Charcoal Slate', swatch: '#52565c' },
] as const;

export const COUNTER_FINISH_CHOICES: readonly CounterFinishChoice[] = [
  { id: 'counter_slab_oak_default', label: 'Warm Oak', swatch: '#c8925a' },
  { id: 'counter_finish_ivory_marble', label: 'Ivory Marble', swatch: '#ede6da' },
  { id: 'counter_finish_forest_green', label: 'Heritage Green', swatch: '#35664e' },
  { id: 'counter_finish_smoked_walnut', label: 'Smoked Walnut', swatch: '#6b4731' },
  { id: 'counter_finish_charcoal_soapstone', label: 'Charcoal Soapstone', swatch: '#4a4e54' },
] as const;

export interface Prototype25DStateSnapshot {
  readonly ready: boolean;
  readonly atmosphere: PrototypeAtmosphereMode;
  readonly wallFinishId: string;
  readonly floorFinishId: string;
  readonly counterFinishId: string;
  readonly debugAnchors: boolean;
  readonly decorateMode: boolean;
  readonly animatedActivity: boolean;
  readonly dialogueVisible: boolean;
  readonly selectedObjectId: string | null;
  readonly draggedObjectId: string | null;
}

export interface Prototype25DMetrics {
  readonly ready: boolean;
  readonly rendererType: 'WebGL' | 'Canvas';
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly activeGameObjects: number;
  readonly floorObjectCount: number;
  readonly textureCount: number;
  readonly estimatedTextureMemoryMB: number;
  readonly shadowCacheHits: number;
  readonly shadowCacheMisses: number;
  readonly shadowCachedCount: number;
  readonly surfaceCacheHits: number;
  readonly surfaceCacheMisses: number;
  readonly surfaceCachedCount: number;
  readonly recentFps: FrameTimeSummary;
  readonly state: Prototype25DStateSnapshot;
}

interface FloorObjectBinding {
  readonly runtime: FloorObjectRuntimeState;
  readonly sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image | null;
  sourceWidth: number;
  sourceHeight: number;
  baseScaleFactor: number;
}

interface CounterPropShadowBinding {
  readonly sprite: Phaser.GameObjects.Image;
  readonly width: number;
}

const PENDANT_POSITIONS = [
  { x: 473, y: 36, fitW: 108, fitH: 126 },
  { x: 723, y: 28, fitW: 118, fitH: 138 },
  { x: 976, y: 36, fitW: 108, fitH: 126 },
] as const;

const SCONCE_POSITION = { x: 88, y: 238 } as const;
const PERSPECTIVE_RUG_TEX_KEY = 'proto25d_rug_jute_perspective';

const DEMO_DIALOGUE_SCRIPT: readonly {
  readonly line: string;
  readonly expression: 'neutral' | 'happy' | 'delighted' | 'confused';
}[] = [
  {
    line: 'Lovely afternoon on Maple Row! Could I get six crisp fuchka with onions, cilantro, and extra tangy tamarind tok?',
    expression: 'neutral',
  },
  {
    line: 'Extra tangy tamarind tok, medium spice, and crisp aloo-chola filling—just the way you always make it!',
    expression: 'happy',
  },
  {
    line: 'Thank you! The warm sunlight by the window tables looks wonderful today—take your time!',
    expression: 'delighted',
  },
];

export interface Restaurant25DSceneHooks {
  readonly onReady?: (scene: Restaurant25DScene) => void;
  readonly onStateChanged?: (snapshot: Prototype25DStateSnapshot) => void;
  readonly ignorePersistedLayout?: boolean;
}

/**
 * Isolated Painterly 2.5D Phaser 4.3.0 Restaurant Renderer Prototype
 * (Task 017.8 + Task 017.8.1 Furniture Naturalism & Grounding Pass).
 *
 * Zero Three.js dependencies. Reuses the existing approved architectural artwork,
 * `RestaurantAssetLoader`, `SurfaceCompositor`, `ShadowRenderer`, `CustomerSprite`,
 * and `DialogueBubble`, with pixel-measured floor-contact origins, localized
 * multi-leg watercolor footprint shadows, native right-facing bistro chairs,
 * 1-point perspective-projected floor rug, unified canonical perspective scaling,
 * decoration-mode placement feedback, and persisted furniture arrangement.
 */
export class Restaurant25DScene extends Phaser.Scene {
  private readonly hooks: Restaurant25DSceneHooks;

  private assetLoader!: RestaurantAssetLoader;
  private surfaceCompositor!: SurfaceCompositor;
  private shadowRenderer!: ShadowRenderer;
  private atmosphereRig!: AtmosphereLightingRig;
  private debugOverlay!: DebugAnchorsOverlay25D;

  // Architectural & customizable surface layers (each independently updatable)
  private exteriorImage!: Phaser.GameObjects.Image;
  private glassSheenImage!: Phaser.GameObjects.Image;
  private shellImage!: Phaser.GameObjects.Image;
  private wallCompositeImage!: Phaser.GameObjects.Image;
  private floorCompositeImage!: Phaser.GameObjects.Image;
  private rugImage!: Phaser.GameObjects.Image;
  private chalkboardImage!: Phaser.GameObjects.Image;
  private wallSconceImage!: Phaser.GameObjects.Image;
  private pendantSprites: Phaser.GameObjects.Image[] = [];

  // Tasteful warm floor placement/selection halo (visible on hover/drag or Decorate Mode)
  private selectionGraphics!: Phaser.GameObjects.Graphics;
  private selectionTag!: Phaser.GameObjects.Text;

  // Customer & dialogue
  private customerSprite!: CustomerSprite;
  private dialogueBubble!: DialogueBubble;
  private dialogueIndex = 0;

  // Foreground continuous service counter & props
  private counterCabinetBase!: Phaser.GameObjects.Image;
  private counterCabinetOverlay!: Phaser.GameObjects.Image;
  private counterSlabBase!: Phaser.GameObjects.Image;
  private counterSlabOverlay!: Phaser.GameObjects.Image;
  private counterPropShadows: CounterPropShadowBinding[] = [];
  private counterProps: Phaser.GameObjects.Image[] = [];

  // Independent Y-sorted floor furniture & parented tabletop props
  private readonly floorBindings = new Map<string, FloorObjectBinding>();
  private readonly floorBindingsList: FloorObjectBinding[] = [];

  // Interactive state
  private ready = false;
  private atmosphere: PrototypeAtmosphereMode = 'daylight';
  private wallFinishId: string = DEFAULT_SURFACE_ITEMS.wall;
  private floorFinishId: string = DEFAULT_SURFACE_ITEMS.floor;
  private counterFinishId: string = DEFAULT_SURFACE_ITEMS.counter;
  private decorateMode = false;
  private hoveredObjectId: string | null = null;
  private selectedObjectId: string | null = null;
  private draggedObjectId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private animatedActivity = false;
  private dialogueVisible = true;
  private elapsedSec = 0;
  private activityChairBaseX = 670;
  private activityChairBaseY = 538;

  // Rolling frame-time ring buffer (last 180 frames for live HUD readout)
  private readonly recentFrameDeltas: number[] = [];
  private lastPerfNow = 0;

  public constructor(hooks: Restaurant25DSceneHooks = {}) {
    super({ key: 'Restaurant25DScene' });
    this.hooks = hooks;
  }

  public preload(): void {
    this.load.image(ASSET_KEYS.COUNTER_POS_REGISTER, '/assets/counter/prop_pos_register.png');
    this.load.image(ASSET_KEYS.COUNTER_TIP_JAR, '/assets/counter/prop_tip_jar.png');
    this.load.image(ASSET_KEYS.COUNTER_SPICE_CADDY, '/assets/counter/prop_spice_caddy.png');
  }

  public create(): void {
    this.cameras.main.setBackgroundColor('#21150f');
    this.assetLoader = new RestaurantAssetLoader(this);
    this.surfaceCompositor = new SurfaceCompositor(this, this.assetLoader);
    this.shadowRenderer = new ShadowRenderer(this);
    this.debugOverlay = new DebugAnchorsOverlay25D(this);

    this.buildPlaceholderLayers();
    this.buildCustomerAndDialogue();
    this.buildCounterProps();

    this.atmosphereRig = buildAtmosphereLightingRig(
      this,
      PENDANT_POSITIONS.map((p) => ({ x: p.x, y: p.y })),
      SCONCE_POSITION,
    );

    this.bindPointerDragHandlers();
    void this.loadInitialSceneAssets();
  }

  public override update(_time: number, _delta: number): void {
    const now = performance.now();
    if (this.lastPerfNow > 0) {
      const dt = now - this.lastPerfNow;
      if (dt > 0 && dt < 2000) {
        this.recentFrameDeltas.push(dt);
        if (this.recentFrameDeltas.length > 180) {
          this.recentFrameDeltas.shift();
        }
      }
    }
    this.lastPerfNow = now;

    if (!this.ready) return;

    const dtSec = Math.min(0.05, Math.max(0.001, _delta / 1000));
    this.elapsedSec += dtSec;

    // Gentle, lightweight ambient animation only when animated activity mode is enabled
    if (this.animatedActivity) {
      this.atmosphereRig.updatePulse(this.elapsedSec, true);

      // Subtle breathing scale on customer portrait (representative live counter animation)
      const breathe = 1 + Math.sin(this.elapsedSec * 2.1) * 0.006;
      this.customerSprite.setScale(1, breathe);

      // Gently slide the center-left chair back & forth slightly if not being dragged by user
      if (this.draggedObjectId !== 'chair_center_l') {
        const chair = this.floorBindings.get('chair_center_l');
        if (chair) {
          const offsetX = Math.sin(this.elapsedSec * 0.9) * 16;
          const offsetY = Math.cos(this.elapsedSec * 0.9) * 10;
          this.repositionFloorObject(
            chair,
            this.activityChairBaseX + offsetX,
            this.activityChairBaseY + offsetY,
          );
          this.resortAllFloorObjects();
        }
      }
    } else {
      this.customerSprite.setScale(1, 1);
    }
  }

  public getStateSnapshot(): Prototype25DStateSnapshot {
    return {
      ready: this.ready,
      atmosphere: this.atmosphere,
      wallFinishId: this.wallFinishId,
      floorFinishId: this.floorFinishId,
      counterFinishId: this.counterFinishId,
      debugAnchors: this.debugOverlay?.isEnabled() ?? false,
      decorateMode: this.decorateMode,
      animatedActivity: this.animatedActivity,
      dialogueVisible: this.dialogueVisible,
      selectedObjectId: this.selectedObjectId,
      draggedObjectId: this.draggedObjectId,
    };
  }

  public getMetrics(): Prototype25DMetrics {
    const texStats = this.estimateTextureInventory();
    const shadowStats = this.shadowRenderer.getCacheStats();
    const surfaceStats = this.surfaceCompositor.getCacheStats();
    const rendererType: 'WebGL' | 'Canvas' =
      this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas';

    return {
      ready: this.ready,
      rendererType,
      canvasWidth: this.game.canvas?.width ?? GAME_WIDTH,
      canvasHeight: this.game.canvas?.height ?? GAME_HEIGHT,
      activeGameObjects: this.children.list.length,
      floorObjectCount: this.floorBindingsList.length,
      textureCount: texStats.count,
      estimatedTextureMemoryMB: texStats.estimatedMB,
      shadowCacheHits: shadowStats.hits,
      shadowCacheMisses: shadowStats.misses,
      shadowCachedCount: shadowStats.cachedKeys.length,
      surfaceCacheHits: surfaceStats.hits,
      surfaceCacheMisses: surfaceStats.misses,
      surfaceCachedCount: surfaceStats.cachedKeys.length,
      recentFps: summarizeFrameTimes(this.recentFrameDeltas),
      state: this.getStateSnapshot(),
    };
  }

  public async setAtmosphere(mode: PrototypeAtmosphereMode): Promise<void> {
    if (this.atmosphere === mode && this.ready) return;
    this.atmosphere = mode;

    const exterior = this.getExteriorSelectionForMode(mode);
    await this.assetLoader.ensureExteriorLoaded(exterior);
    if (!this.sys || !this.sys.isActive()) return;

    if (this.textures.exists(exterior.textureKey)) {
      this.exteriorImage
        .setTexture(exterior.textureKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }

    const isEvening = mode === 'evening';
    this.glassSheenImage.setAlpha(isEvening ? 0.34 : 0.62);
    this.atmosphereRig.setMode(mode);

    // Per-sprite setTint() is zero-cost in WebGL, but expensive on Canvas software fallback.
    if (this.game.renderer.type === Phaser.WEBGL) {
      const archTint = isEvening ? 0xd8dce8 : 0xffffff;
      const furnitureTint = isEvening ? 0xe5e3ea : 0xffffff;
      const counterTint = isEvening ? 0xebe6e2 : 0xffffff;

      this.shellImage.setTint(archTint);
      this.wallCompositeImage.setTint(archTint);
      this.floorCompositeImage.setTint(archTint);
      this.rugImage.setTint(furnitureTint);
      this.chalkboardImage.setTint(archTint);
      this.wallSconceImage.setTint(isEvening ? 0xfff3de : 0xffffff);
      for (const pendant of this.pendantSprites) {
        pendant.setTint(isEvening ? 0xfff2dc : 0xffffff);
      }
      for (const binding of this.floorBindingsList) {
        binding.sprite.setTint(furnitureTint);
      }
      this.counterCabinetBase.setTint(counterTint);
      this.counterCabinetOverlay.setTint(counterTint);
      this.counterSlabBase.setTint(counterTint);
      this.counterSlabOverlay.setTint(counterTint);
      for (const prop of this.counterProps) {
        prop.setTint(counterTint);
      }
    } else if (isEvening) {
      this.atmosphereRig.eveningGradeImage.setAlpha(1.0);
    }

    this.refreshAllShadowTextures();
    this.notifyStateChanged();
  }

  public async setWallFinish(itemId: string): Promise<void> {
    this.wallFinishId = itemId;
    await this.assetLoader.ensureItemLoaded(itemId);
    if (!this.sys || !this.sys.isActive()) return;

    const wallKey = this.surfaceCompositor.getOrCreateWallComposite(itemId);
    if (wallKey && this.textures.exists(wallKey)) {
      this.wallCompositeImage
        .setTexture(wallKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    } else {
      this.wallCompositeImage.setVisible(false);
    }
    this.notifyStateChanged();
  }

  public async setFloorFinish(itemId: string): Promise<void> {
    this.floorFinishId = itemId;
    await this.assetLoader.ensureItemLoaded(itemId);
    if (!this.sys || !this.sys.isActive()) return;

    const floorKey = this.surfaceCompositor.getOrCreateFloorComposite(itemId);
    if (floorKey && this.textures.exists(floorKey)) {
      this.floorCompositeImage
        .setTexture(floorKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    } else {
      this.floorCompositeImage.setVisible(false);
    }
    this.notifyStateChanged();
  }

  public async setCounterFinish(itemId: string): Promise<void> {
    this.counterFinishId = itemId;
    await this.assetLoader.ensureItemLoaded(itemId);
    if (!this.sys || !this.sys.isActive()) return;

    const counterKey = this.surfaceCompositor.getOrCreateCounterComposite(itemId);
    if (counterKey && this.textures.exists(counterKey)) {
      this.counterSlabOverlay
        .setTexture(counterKey)
        .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
        .setVisible(true);
    } else {
      this.counterSlabOverlay.setVisible(false);
    }

    const cabinetKey = this.surfaceCompositor.getOrCreateCounterCabinetComposite(itemId);
    if (cabinetKey && this.textures.exists(cabinetKey)) {
      this.counterCabinetOverlay
        .setTexture(cabinetKey)
        .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
        .setVisible(true);
    } else {
      this.counterCabinetOverlay.setVisible(false);
    }
    this.notifyStateChanged();
  }

  public setDebugAnchors(enabled: boolean): void {
    this.debugOverlay.setEnabled(
      enabled,
      this.floorBindingsList.map((b) => b.runtime),
      this.draggedObjectId,
    );
    this.notifyStateChanged();
  }

  public setDecorateMode(enabled: boolean): void {
    this.decorateMode = enabled;
    if (enabled && !this.selectedObjectId) {
      this.selectedObjectId = 'table_center';
    } else if (!enabled && !this.draggedObjectId) {
      this.selectedObjectId = null;
    }
    this.redrawSelectionFeedback();
    this.notifyStateChanged();
  }

  public selectFloorObject(objectId: string | null): void {
    if (objectId && !this.floorBindings.has(objectId)) {
      return;
    }
    this.selectedObjectId = objectId;
    this.redrawSelectionFeedback();
    this.notifyStateChanged();
  }

  public setAnimatedActivity(enabled: boolean): void {
    this.animatedActivity = enabled;
    const chair = this.floorBindings.get('chair_center_l');
    if (chair) {
      this.activityChairBaseX = chair.runtime.worldX;
      this.activityChairBaseY = chair.runtime.worldY;
    }
    if (!enabled) {
      this.atmosphereRig.setMode(this.atmosphere);
      this.customerSprite.setScale(1, 1);
    }
    this.notifyStateChanged();
  }

  public setDialogueVisible(enabled: boolean): void {
    this.dialogueVisible = enabled;
    this.dialogueBubble?.setVisible(enabled);
    this.notifyStateChanged();
  }

  public resetFurnitureLayout(): void {
    try {
      window.localStorage.removeItem(LAYOUT_STORAGE_KEY_25D);
    } catch {
      // Ignore storage errors in sandboxed frames
    }
    for (const binding of this.floorBindingsList) {
      if (binding.runtime.spec.parentObjectId) continue;
      this.repositionFloorObject(
        binding,
        binding.runtime.spec.initialX,
        binding.runtime.spec.initialY,
      );
    }
    const chair = this.floorBindings.get('chair_center_l');
    if (chair) {
      this.activityChairBaseX = chair.runtime.worldX;
      this.activityChairBaseY = chair.runtime.worldY;
    }
    this.resortAllFloorObjects();
    this.redrawSelectionFeedback();
    this.redrawDebugIfEnabled();
    this.notifyStateChanged();
  }

  public moveFloorObjectById(
    objectId: string,
    targetX: number,
    targetY: number,
  ): boolean {
    const binding = this.floorBindings.get(objectId);
    if (!binding || !binding.runtime.spec.draggable) return false;
    this.repositionFloorObject(binding, targetX, targetY);
    if (objectId === 'chair_center_l') {
      this.activityChairBaseX = binding.runtime.worldX;
      this.activityChairBaseY = binding.runtime.worldY;
    }
    this.resortAllFloorObjects();
    this.persistCurrentLayout();
    this.redrawSelectionFeedback();
    this.redrawDebugIfEnabled();
    this.notifyStateChanged();
    return true;
  }

  public getFloorObjectsSnapshot(): readonly FloorObjectRuntimeState[] {
    return this.floorBindingsList.map((b) => ({ ...b.runtime }));
  }

  // ---------------------------------------------------------------------------
  // Private initialization & rendering helpers
  // ---------------------------------------------------------------------------

  private getExteriorSelectionForMode(
    mode: PrototypeAtmosphereMode,
  ): ExteriorBackdropSelection {
    return resolveExteriorBackdrop(1, mode === 'evening' ? 1170 : 720, false);
  }

  private buildPlaceholderLayers(): void {
    const makeLayer = (
      x: number,
      y: number,
      w: number,
      h: number,
      depth: number,
    ): Phaser.GameObjects.Image =>
      this.add
        .image(x, y, '__DEFAULT')
        .setOrigin(0, 0)
        .setDisplaySize(w, h)
        .setDepth(depth)
        .setVisible(false);

    this.exteriorImage = makeLayer(
      0,
      SHELL_OFFSET_Y,
      SHELL_LOGICAL_WIDTH,
      SHELL_LOGICAL_HEIGHT,
      RENDER_BAND_LIMITS_25D.EXTERIOR,
    );
    this.glassSheenImage = makeLayer(
      0,
      SHELL_OFFSET_Y,
      SHELL_LOGICAL_WIDTH,
      SHELL_LOGICAL_HEIGHT,
      RENDER_BAND_LIMITS_25D.WINDOW_GLASS,
    ).setAlpha(0.62);
    this.shellImage = makeLayer(
      0,
      SHELL_OFFSET_Y,
      SHELL_LOGICAL_WIDTH,
      SHELL_LOGICAL_HEIGHT,
      RENDER_BAND_LIMITS_25D.SHELL,
    );
    this.wallCompositeImage = makeLayer(
      0,
      SHELL_OFFSET_Y,
      SHELL_LOGICAL_WIDTH,
      SHELL_LOGICAL_HEIGHT,
      RENDER_BAND_LIMITS_25D.WALL_MATERIAL,
    );
    this.floorCompositeImage = makeLayer(
      0,
      SHELL_OFFSET_Y,
      SHELL_LOGICAL_WIDTH,
      SHELL_LOGICAL_HEIGHT,
      RENDER_BAND_LIMITS_25D.FLOOR_MATERIAL,
    );

    // Perspective-foreshortened braided jute rug seated beneath the central table group
    this.rugImage = this.add
      .image(736, 535, '__DEFAULT')
      .setOrigin(0.5, 0.5)
      .setDepth(RENDER_BAND_LIMITS_25D.FLOOR_RUGS)
      .setVisible(false);

    // Subtle warm floor placement/selection halo drawn cleanly on the floor beneath furniture legs
    this.selectionGraphics = this.add
      .graphics()
      .setDepth(RENDER_BAND_LIMITS_25D.FLOOR_SHADOWS_MAX + 0.08);
    this.selectionTag = this.add
      .text(0, 0, '', {
        fontFamily: FONTS.UI,
        fontSize: '11px',
        fontStyle: '700',
        color: '#FFF7E8',
        backgroundColor: 'rgba(42, 26, 18, 0.88)',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_BAND_LIMITS_25D.ATMOSPHERE_LIGHTING + 1)
      .setVisible(false);

    this.chalkboardImage = this.add
      .image(1216, 266, '__DEFAULT')
      .setOrigin(0.5, 0.5)
      .setDepth(RENDER_BAND_LIMITS_25D.WALL_DECOR)
      .setVisible(false);

    this.wallSconceImage = this.add
      .image(SCONCE_POSITION.x, SCONCE_POSITION.y, '__DEFAULT')
      .setOrigin(0.5, 0.5)
      .setFlipX(false)
      .setDepth(RENDER_BAND_LIMITS_25D.WALL_DECOR + 0.5)
      .setVisible(false);

    this.pendantSprites = PENDANT_POSITIONS.map((p) =>
      this.add
        .image(p.x, p.y, '__DEFAULT')
        .setOrigin(0.5, 0.08)
        .setDepth(RENDER_BAND_LIMITS_25D.CEILING_LIGHTS)
        .setVisible(false),
    );

    this.counterCabinetBase = makeLayer(
      0,
      COUNTER_CABINET_TOP_Y,
      GAME_WIDTH,
      COUNTER_CABINET_HEIGHT,
      RENDER_BAND_LIMITS_25D.COUNTER_CABINET,
    );
    this.counterCabinetOverlay = makeLayer(
      0,
      COUNTER_CABINET_TOP_Y,
      GAME_WIDTH,
      COUNTER_CABINET_HEIGHT,
      RENDER_BAND_LIMITS_25D.COUNTER_CABINET + 0.1,
    );
    this.counterSlabBase = makeLayer(
      0,
      COUNTER_SLAB_TOP_Y,
      GAME_WIDTH,
      COUNTER_SLAB_HEIGHT,
      RENDER_BAND_LIMITS_25D.COUNTER_WORKTOP,
    );
    this.counterSlabOverlay = makeLayer(
      0,
      COUNTER_SLAB_TOP_Y,
      GAME_WIDTH,
      COUNTER_SLAB_HEIGHT,
      RENDER_BAND_LIMITS_25D.COUNTER_WORKTOP + 0.4,
    );
  }

  private buildCustomerAndDialogue(): void {
    const customerDef = getCustomerById('FACE_001');
    this.customerSprite = new CustomerSprite(
      this,
      COUNTER_CUSTOMER_ANCHOR_X,
      COUNTER_CUSTOMER_ANCHOR_Y,
      customerDef,
      'spring',
    );
    this.customerSprite.setDepth(RENDER_BAND_LIMITS_25D.CUSTOMER);

    const first = DEMO_DIALOGUE_SCRIPT[0]!;
    this.dialogueBubble = new DialogueBubble(this, {
      x: 842,
      y: 184,
      speakerName: `${customerDef.name} · Regular`,
      dialogue: first.line,
      primaryLabel: 'Okay',
      secondaryLabel: 'What?',
      onPrimaryAction: () => {
        this.dialogueIndex = (this.dialogueIndex + 1) % DEMO_DIALOGUE_SCRIPT.length;
        const step = DEMO_DIALOGUE_SCRIPT[this.dialogueIndex]!;
        this.customerSprite.setExpression(step.expression);
        this.dialogueBubble.updateContent({
          speakerName: `${customerDef.name} · Regular`,
          dialogue: step.line,
          primaryLabel: 'Okay',
          secondaryLabel: 'What?',
          enabled: true,
        });
      },
      onSecondaryAction: () => {
        this.dialogueIndex = 1;
        const step = DEMO_DIALOGUE_SCRIPT[1]!;
        this.customerSprite.setExpression('confused');
        this.dialogueBubble.updateContent({
          speakerName: `${customerDef.name} · Regular`,
          dialogue: step.line,
          primaryLabel: 'Okay',
          secondaryLabel: 'What?',
          enabled: true,
        });
      },
    });
    this.dialogueBubble.setDepth(RENDER_BAND_LIMITS_25D.DIALOGUE_BUBBLE);
  }

  private buildCounterProps(): void {
    const shadowBand = this.getCurrentShadowTimeBand();
    const shadowDefs = [
      { x: 106, y: 632, width: 146 },
      { x: 416, y: 626, width: 68 },
      { x: 1172, y: 624, width: 136 },
    ];
    for (const def of shadowDefs) {
      const entry = this.shadowRenderer.getOrCreateShadow(
        'counter_prop',
        def.width,
        shadowBand,
      );
      if (entry) {
        const sprite = this.add
          .image(def.x, def.y, entry.textureKey)
          .setOrigin(entry.originX, entry.originY)
          .setDepth(RENDER_BAND_LIMITS_25D.COUNTER_SHADOWS);
        this.counterPropShadows.push({ sprite, width: def.width });
      }
    }

    const posRegister = this.add
      .image(106, 636, ASSET_KEYS.COUNTER_POS_REGISTER)
      .setOrigin(0.5, 1)
      .setScale(0.41)
      .setDepth(RENDER_BAND_LIMITS_25D.COUNTER_PROPS);

    const tipJar = this.add
      .image(416, 630, ASSET_KEYS.COUNTER_TIP_JAR)
      .setOrigin(0.5, 1)
      .setScale(0.38)
      .setDepth(RENDER_BAND_LIMITS_25D.COUNTER_PROPS);

    const spiceCaddy = this.add
      .image(1172, 628, ASSET_KEYS.COUNTER_SPICE_CADDY)
      .setOrigin(0.5, 1)
      .setScale(0.39)
      .setDepth(RENDER_BAND_LIMITS_25D.COUNTER_PROPS);

    this.counterProps = [posRegister, tipJar, spiceCaddy];
  }

  private async loadInitialSceneAssets(): Promise<void> {
    const dayExterior = this.getExteriorSelectionForMode('daylight');
    const fixedItems = [
      this.wallFinishId,
      this.floorFinishId,
      this.counterFinishId,
      'rug_jute_default',
      'wall_chalkboard_menu_default',
      'lighting_antique_brass_wall_sconce',
      'pendant_lamps_terracotta_default',
      ...REPRESENTATIVE_FLOOR_OBJECTS.map((o) => o.itemId),
    ];
    const uniqueItems = Array.from(new Set(fixedItems));

    await Promise.all([
      this.assetLoader.ensureStructuralAssets(),
      this.assetLoader.ensureExteriorLoaded(dayExterior),
      ...uniqueItems.map((id) => this.assetLoader.ensureItemLoaded(id)),
    ]);

    // Register the artist's native right-facing bistro chair (`topThree[2]`)
    await this.assetLoader.ensureBistroRightChairTexture();

    if (!this.sys || !this.sys.isActive()) return;

    // 1. Structural architecture + exterior
    if (this.textures.exists(dayExterior.textureKey)) {
      this.exteriorImage
        .setTexture(dayExterior.textureKey)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }
    if (this.textures.exists(STRUCTURAL_TEXTURE_KEYS.GLASS_SHEEN)) {
      this.glassSheenImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.GLASS_SHEEN)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }
    if (this.textures.exists(STRUCTURAL_TEXTURE_KEYS.SHELL)) {
      this.shellImage
        .setTexture(STRUCTURAL_TEXTURE_KEYS.SHELL)
        .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
        .setVisible(true);
    }
    if (this.textures.exists(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)) {
      this.counterCabinetBase
        .setTexture(STRUCTURAL_TEXTURE_KEYS.COUNTER_CABINET_BASE)
        .setDisplaySize(GAME_WIDTH, COUNTER_CABINET_HEIGHT)
        .setVisible(true);
    }
    if (this.textures.exists(STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT)) {
      this.counterSlabBase
        .setTexture(STRUCTURAL_TEXTURE_KEYS.COUNTER_SLAB_DEFAULT)
        .setDisplaySize(GAME_WIDTH, COUNTER_SLAB_HEIGHT)
        .setVisible(true);
    }

    // 2. Initial customizable surface composites
    await this.setFloorFinish(this.floorFinishId);
    await this.setWallFinish(this.wallFinishId);
    await this.setCounterFinish(this.counterFinishId);

    // 3. Perspective-projected braided jute rug, wall chalkboard, brass sconce, & 3 pendants
    this.applyPerspectiveFloorRug('rug_jute_default');
    this.applyFittedFixedSprite(
      this.chalkboardImage,
      'wall_chalkboard_menu_default',
      112,
      132,
    );
    this.applyFittedFixedSprite(
      this.wallSconceImage,
      'lighting_antique_brass_wall_sconce',
      68,
      82,
    );
    for (let i = 0; i < this.pendantSprites.length; i++) {
      const def = PENDANT_POSITIONS[i]!;
      this.applyFittedFixedSprite(
        this.pendantSprites[i]!,
        'pendant_lamps_terracotta_default',
        def.fitW,
        def.fitH,
      );
    }

    // 4. Build all independent floor-standing & parented tabletop objects
    this.buildIndependentFloorObjects();

    this.ready = true;
    this.notifyStateChanged();
    this.hooks.onReady?.(this);
  }

  /**
   * Projects the top-down `rug_jute_default` artwork once into a 1-point perspective
   * trapezoid matching Maple Row's floor plane (`STAGE_VANISHING_POINT`), with a soft
   * 2px recessed rim shadow so the braided rug lies flat on the floor tiles instead of
   * reading as a vertical flat card.
   */
  private applyPerspectiveFloorRug(itemId: string): void {
    const item = getCatalogItemById(itemId);
    if (!item) return;
    const srcKey = getItemTextureKey(item);
    if (!this.textures.exists(srcKey)) return;

    if (!this.textures.exists(PERSPECTIVE_RUG_TEX_KEY)) {
      const srcTex = this.textures.get(srcKey);
      const srcImg = srcTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
      if (srcImg && srcImg.width > 0 && srcImg.height > 0) {
        const frontW = 292;
        const backW = 232;
        const rugH = 54;
        const padX = 12;
        const padY = 10;
        const cw = frontW + padX * 2;
        const ch = rugH + padY * 2;
        const cx = cw / 2;

        // First project the braided jute rug onto an intermediate canvas so its exact rounded alpha contour is known
        const rugLayer = document.createElement('canvas');
        rugLayer.width = cw;
        rugLayer.height = ch;
        const rctx = rugLayer.getContext('2d');

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');

        if (rctx && ctx) {
          rctx.imageSmoothingEnabled = true;
          rctx.imageSmoothingQuality = 'high';

          for (let row = 0; row < rugH; row++) {
            const t = row / Math.max(1, rugH - 1);
            const srcT = Math.pow(t, 0.88);
            const sy = Math.min(srcImg.height - 1, Math.floor(srcT * (srcImg.height - 1)));
            const sh = Math.max(1, Math.ceil(srcImg.height / rugH) + 1);
            const rowW = backW + (frontW - backW) * t;
            const dx = cx - rowW / 2;
            rctx.drawImage(
              srcImg,
              0,
              sy,
              srcImg.width,
              Math.min(sh, srcImg.height - sy),
              dx,
              padY + row,
              rowW,
              1.4,
            );
          }

          // Subtle rear ambient depth shading masked strictly inside the rug silhouette
          const rearGrad = rctx.createLinearGradient(0, padY, 0, padY + 14);
          rearGrad.addColorStop(0, 'rgba(64, 42, 30, 0.14)');
          rearGrad.addColorStop(1, 'rgba(64, 42, 30, 0)');
          rctx.globalCompositeOperation = 'source-atop';
          rctx.fillStyle = rearGrad;
          rctx.fillRect(0, padY, cw, 14);
          rctx.globalCompositeOperation = 'source-over';

          // Build an exact alpha-matched warm plum-umber floor contact shadow (zero square corner bleed!)
          const shadowLayer = document.createElement('canvas');
          shadowLayer.width = cw;
          shadowLayer.height = ch;
          const sctx = shadowLayer.getContext('2d');
          if (sctx) {
            sctx.drawImage(rugLayer, 0, 0);
            sctx.globalCompositeOperation = 'source-in';
            sctx.fillStyle = 'rgba(58, 36, 30, 0.28)';
            sctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(shadowLayer, 1.5, 2.5);
            ctx.globalAlpha = 0.55;
            ctx.drawImage(shadowLayer, -0.5, 1.5);
            ctx.globalAlpha = 1.0;
          }

          ctx.drawImage(rugLayer, 0, 0);
          this.textures.addCanvas(PERSPECTIVE_RUG_TEX_KEY, canvas);
        }
      }
    }

    if (this.textures.exists(PERSPECTIVE_RUG_TEX_KEY)) {
      this.rugImage
        .setTexture(PERSPECTIVE_RUG_TEX_KEY)
        .setPosition(736, 535)
        .setOrigin(0.5, 0.5)
        .setScale(1)
        .setAlpha(0.95)
        .setVisible(true);
    } else {
      this.applyFittedFixedSprite(this.rugImage, itemId, 266, 62);
    }
  }

  private applyFittedFixedSprite(
    sprite: Phaser.GameObjects.Image,
    itemId: string,
    fitW: number,
    fitH: number,
  ): void {
    const item = getCatalogItemById(itemId);
    if (!item) return;
    const key = getItemTextureKey(item);
    if (!this.textures.exists(key)) return;
    sprite.setTexture(key);
    const srcW = Math.max(1, sprite.width);
    const srcH = Math.max(1, sprite.height);
    const scale = Math.min(fitW / srcW, fitH / srcH) * (item.scaleAdjust ?? 1);
    sprite.setScale(scale).setVisible(true);
  }

  private buildIndependentFloorObjects(): void {
    const savedPositions = this.hooks.ignorePersistedLayout
      ? {}
      : this.readPersistedLayout();

    for (const spec of REPRESENTATIVE_FLOOR_OBJECTS) {
      const item = getCatalogItemById(spec.itemId);
      if (!item) continue;
      const texKey =
        spec.customTextureKey && this.textures.exists(spec.customTextureKey)
          ? spec.customTextureKey
          : getItemTextureKey(item);
      if (!this.textures.exists(texKey)) continue;

      const sprite = this.add
        .image(spec.initialX, spec.initialY, texKey)
        .setOrigin(spec.artworkOriginX, spec.artworkOriginY)
        .setFlipX(Boolean(spec.flipX));

      const srcW = Math.max(1, sprite.width);
      const srcH = Math.max(1, sprite.height);
      const baseScaleFactor = Math.min(
        spec.baseFitWidth / srcW,
        spec.baseFitHeight / srcH,
      );

      const displayW = srcW * baseScaleFactor;
      const displayH = srcH * baseScaleFactor;
      const profile = getGroundingProfile(spec.groundingProfileId);

      let shadowSprite: Phaser.GameObjects.Image | null = null;
      if (spec.shadowKind !== 'none') {
        shadowSprite = this.add
          .image(spec.initialX, spec.initialY, '__DEFAULT')
          .setOrigin(0.5, 0.5)
          .setAlpha(spec.kind === 'tabletop' ? 0.78 : 0.96)
          .setDepth(RENDER_BAND_LIMITS_25D.FLOOR_SHADOWS_MIN);
      }

      const runtime: FloorObjectRuntimeState = {
        spec,
        worldX: spec.initialX,
        worldY: spec.initialY,
        perspectiveScale: 1,
        displayWidth: displayW,
        displayHeight: displayH,
        sortingBaselineY: spec.initialY + spec.sortingOffset,
        renderDepth: RENDER_BAND_LIMITS_25D.FLOOR_FURNITURE_MIN,
        interactionRect: computeInteractionRect(
          spec.initialX,
          spec.initialY,
          spec.artworkOriginX,
          spec.artworkOriginY,
          displayW,
          displayH,
        ),
        shadowBounds: null,
        footContactsWorld: computeFootContactWorldPoints(
          spec.initialX,
          spec.initialY,
          displayW,
          displayH,
          profile,
          Boolean(spec.flipX),
        ),
      };

      const binding: FloorObjectBinding = {
        runtime,
        sprite,
        shadow: shadowSprite,
        sourceWidth: srcW,
        sourceHeight: srcH,
        baseScaleFactor,
      };

      if (spec.draggable) {
        sprite.setInteractive({
          useHandCursor: true,
          pixelPerfect: false,
        });
        sprite.on('pointerover', () => {
          if (this.draggedObjectId) return;
          this.hoveredObjectId = spec.id;
          sprite.setScale(binding.baseScaleFactor * binding.runtime.perspectiveScale * 1.018);
          this.redrawSelectionFeedback();
        });
        sprite.on('pointerout', () => {
          if (this.draggedObjectId === spec.id) return;
          if (this.hoveredObjectId === spec.id) {
            this.hoveredObjectId = null;
          }
          sprite.setScale(binding.baseScaleFactor * binding.runtime.perspectiveScale);
          this.redrawSelectionFeedback();
        });
        sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          this.draggedObjectId = spec.id;
          this.selectedObjectId = spec.id;
          this.hoveredObjectId = spec.id;
          this.dragOffsetX = binding.runtime.worldX - pointer.worldX;
          this.dragOffsetY = binding.runtime.worldY - pointer.worldY;
          sprite.setScale(binding.baseScaleFactor * binding.runtime.perspectiveScale * 1.032);
          this.redrawSelectionFeedback();
          this.redrawDebugIfEnabled();
          this.notifyStateChanged();
        });
      }

      this.floorBindings.set(spec.id, binding);
      this.floorBindingsList.push(binding);
    }

    // Apply unified canonical perspective scale, foot clamping, multi-leg shadows & child sync
    for (const binding of this.floorBindingsList) {
      if (binding.runtime.spec.parentObjectId) continue;
      const saved = savedPositions[binding.runtime.spec.id];
      const startX = saved ? saved.x : binding.runtime.spec.initialX;
      const startY = saved ? saved.y : binding.runtime.spec.initialY;
      this.repositionFloorObject(binding, startX, startY);
    }

    const chair = this.floorBindings.get('chair_center_l');
    if (chair) {
      this.activityChairBaseX = chair.runtime.worldX;
      this.activityChairBaseY = chair.runtime.worldY;
    }

    this.resortAllFloorObjects();
    this.redrawSelectionFeedback();
  }

  private bindPointerDragHandlers(): void {
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.draggedObjectId || !pointer.isDown) return;
      const binding = this.floorBindings.get(this.draggedObjectId);
      if (!binding) return;

      this.repositionFloorObject(
        binding,
        pointer.worldX + this.dragOffsetX,
        pointer.worldY + this.dragOffsetY,
      );
      binding.sprite.setScale(
        binding.baseScaleFactor * binding.runtime.perspectiveScale * 1.032,
      );
      if (this.draggedObjectId === 'chair_center_l') {
        this.activityChairBaseX = binding.runtime.worldX;
        this.activityChairBaseY = binding.runtime.worldY;
      }
      this.resortAllFloorObjects();
      this.redrawSelectionFeedback();
      this.redrawDebugIfEnabled();
    });

    const endDrag = (): void => {
      if (!this.draggedObjectId) return;
      const binding = this.floorBindings.get(this.draggedObjectId);
      if (binding) {
        binding.sprite.setScale(
          binding.baseScaleFactor * binding.runtime.perspectiveScale,
        );
      }
      this.draggedObjectId = null;
      this.persistCurrentLayout();
      this.redrawSelectionFeedback();
      this.redrawDebugIfEnabled();
      this.notifyStateChanged();
    };

    this.input.on('pointerup', endDrag);
    this.input.on('pointerupoutside', endDrag);
  }

  private repositionFloorObject(
    binding: FloorObjectBinding,
    rawX: number,
    rawY: number,
  ): void {
    const spec: FloorObjectSpec = binding.runtime.spec;
    const profile = getGroundingProfile(spec.groundingProfileId);

    // Estimate scale at proposed Y to compute accurate foot clearance offsets
    const estScale = computePerspectiveScaleAtY(rawY, spec.refFloorY);
    const estDisplayW = binding.sourceWidth * binding.baseScaleFactor * estScale;
    const estDisplayH = binding.sourceHeight * binding.baseScaleFactor * estScale;
    const halfFootprint = Math.max(20, estDisplayW * profile.halfFootprintRatioX);
    const rearFootOffsetPx = Math.max(
      0,
      (profile.contactOriginY - profile.highestFootNy) * estDisplayH,
    );
    const frontFootOffsetPx = Math.max(
      0,
      (profile.lowestFootNy - profile.contactOriginY) * estDisplayH,
    );

    const clamped = clampToWalkableFloor(
      rawX,
      rawY,
      halfFootprint,
      spec.kind === 'plant',
      rearFootOffsetPx,
      frontFootOffsetPx,
    );

    const perspScale = computePerspectiveScaleAtY(clamped.y, spec.refFloorY);
    const nextScale = binding.baseScaleFactor * perspScale;
    const displayW = binding.sourceWidth * nextScale;
    const displayH = binding.sourceHeight * nextScale;

    binding.runtime.worldX = clamped.x;
    binding.runtime.worldY = clamped.y;
    binding.runtime.perspectiveScale = perspScale;
    binding.runtime.displayWidth = displayW;
    binding.runtime.displayHeight = displayH;
    binding.runtime.interactionRect = computeInteractionRect(
      clamped.x,
      clamped.y,
      spec.artworkOriginX,
      spec.artworkOriginY,
      displayW,
      displayH,
    );
    binding.runtime.footContactsWorld = computeFootContactWorldPoints(
      clamped.x,
      clamped.y,
      displayW,
      displayH,
      profile,
      Boolean(spec.flipX),
    );

    binding.sprite.setPosition(clamped.x, clamped.y).setScale(nextScale);
    this.updateObjectShadow(binding);
    this.syncChildrenOf(binding);
  }

  private syncChildrenOf(parentBinding: FloorObjectBinding): void {
    const parentId = parentBinding.runtime.spec.id;
    const px = parentBinding.runtime.worldX;
    const py = parentBinding.runtime.worldY;
    const pScale = parentBinding.runtime.perspectiveScale;

    for (const child of this.floorBindingsList) {
      if (child.runtime.spec.parentObjectId !== parentId) continue;
      const profile = getGroundingProfile(child.runtime.spec.groundingProfileId);
      const ox = (child.runtime.spec.parentOffsetX ?? 0) * pScale;
      const oy = (child.runtime.spec.parentOffsetY ?? 0) * pScale;
      const cx = Math.round(px + ox);
      const cy = Math.round(py + oy);
      const nextScale = child.baseScaleFactor * pScale;
      const displayW = child.sourceWidth * nextScale;
      const displayH = child.sourceHeight * nextScale;

      child.runtime.worldX = cx;
      child.runtime.worldY = cy;
      child.runtime.perspectiveScale = pScale;
      child.runtime.displayWidth = displayW;
      child.runtime.displayHeight = displayH;
      child.runtime.interactionRect = computeInteractionRect(
        cx,
        cy,
        child.runtime.spec.artworkOriginX,
        child.runtime.spec.artworkOriginY,
        displayW,
        displayH,
      );
      child.runtime.footContactsWorld = computeFootContactWorldPoints(
        cx,
        cy,
        displayW,
        displayH,
        profile,
        Boolean(child.runtime.spec.flipX),
      );
      child.sprite.setPosition(cx, cy).setScale(nextScale);
      this.updateObjectShadow(child);
    }
  }

  private updateObjectShadow(binding: FloorObjectBinding): void {
    const spec = binding.runtime.spec;
    if (spec.shadowKind === 'none' || !binding.shadow) {
      binding.runtime.shadowBounds = null;
      return;
    }

    const timeBand = this.getCurrentShadowTimeBand();
    const profile = getGroundingProfile(spec.groundingProfileId);
    const entry = this.shadowRenderer.getOrCreateFootprintShadow(
      spec.groundingProfileId,
      binding.runtime.displayWidth * spec.shadowWidthScale,
      binding.runtime.displayHeight * spec.shadowWidthScale,
      profile,
      timeBand,
    );
    if (!entry) return;

    const sx = binding.runtime.worldX;
    const sy = binding.runtime.worldY + spec.shadowOffsetY;
    if (binding.shadow.texture.key !== entry.textureKey) {
      binding.shadow.setTexture(entry.textureKey);
    }
    binding.shadow.setPosition(sx, sy).setOrigin(entry.originX, entry.originY);
    binding.runtime.shadowBounds = {
      x: Math.round(sx - entry.canvasWidth * entry.originX),
      y: Math.round(sy - entry.canvasHeight * entry.originY),
      width: entry.canvasWidth,
      height: entry.canvasHeight,
    };
  }

  private refreshAllShadowTextures(): void {
    const band = this.getCurrentShadowTimeBand();
    for (const binding of this.floorBindingsList) {
      this.updateObjectShadow(binding);
    }
    for (const item of this.counterPropShadows) {
      const entry = this.shadowRenderer.getOrCreateShadow(
        'counter_prop',
        item.width,
        band,
      );
      if (entry && item.sprite.texture.key !== entry.textureKey) {
        item.sprite
          .setTexture(entry.textureKey)
          .setOrigin(entry.originX, entry.originY);
      }
    }
    this.redrawDebugIfEnabled();
  }

  private resortAllFloorObjects(): void {
    const sorted = computeFloorSortOrder(
      this.floorBindingsList.map((b) => ({
        id: b.runtime.spec.id,
        kind: b.runtime.spec.kind,
        floorContactY: b.runtime.worldY,
        sortingOffset: b.runtime.spec.sortingOffset,
        tieBreakerOrder: b.runtime.spec.tieBreakerOrder,
        parentObjectId: b.runtime.spec.parentObjectId,
      })),
    );

    const total = sorted.length;
    for (const res of sorted) {
      const binding = this.floorBindings.get(res.id);
      if (!binding) continue;
      binding.runtime.sortingBaselineY = res.sortingBaselineY;
      binding.runtime.renderDepth = res.renderDepth;
      binding.sprite.setDepth(res.renderDepth);
      if (binding.shadow) {
        if (binding.runtime.spec.kind === 'tabletop') {
          // Tabletop prop shadows sit strictly on the tabletop beneath the prop itself
          binding.shadow.setDepth(Number((res.renderDepth - 0.025).toFixed(4)));
        } else {
          binding.shadow.setDepth(computeFloorShadowDepth(res.rankIndex, total));
        }
      }
    }
  }

  /**
   * Renders a restrained, warm illustrated floor placement ring for hover/selection/drag
   * and Decoration Mode, keeping the floor legible without harsh neon or box outlines.
   */
  private redrawSelectionFeedback(): void {
    if (!this.selectionGraphics || !this.selectionTag) return;
    const g = this.selectionGraphics;
    g.clear();

    const activeId = this.draggedObjectId ?? this.hoveredObjectId ?? (this.decorateMode ? this.selectedObjectId : null);

    // In Decorate Mode, draw subtle parchment floor placement ellipses under all movable items
    if (this.decorateMode) {
      for (const binding of this.floorBindingsList) {
        if (!binding.runtime.spec.draggable) continue;
        if (binding.runtime.spec.id === activeId) continue;
        const profile = getGroundingProfile(binding.runtime.spec.groundingProfileId);
        const rx = Math.max(24, binding.runtime.displayWidth * profile.halfFootprintRatioX * 1.15);
        const ry = Math.max(10, binding.runtime.displayHeight * profile.footprintDepthRatioY * 0.62);
        g.fillStyle(0xf6e6c8, 0.14);
        g.fillEllipse(binding.runtime.worldX, binding.runtime.worldY, rx * 2, ry * 2);
        g.lineStyle(1.3, 0xe8c78e, 0.56);
        g.strokeEllipse(binding.runtime.worldX, binding.runtime.worldY, rx * 2, ry * 2);
      }
    }

    if (!activeId) {
      this.selectionTag.setVisible(false);
      return;
    }

    const active = this.floorBindings.get(activeId);
    if (!active || !active.runtime.spec.draggable) {
      this.selectionTag.setVisible(false);
      return;
    }

    const profile = getGroundingProfile(active.runtime.spec.groundingProfileId);
    const rx = Math.max(26, active.runtime.displayWidth * profile.halfFootprintRatioX * 1.24);
    const ry = Math.max(11, active.runtime.displayHeight * profile.footprintDepthRatioY * 0.72);
    const isDragging = this.draggedObjectId === activeId;

    // Warm golden-ochre placement halo grounded directly on the floor plane
    g.fillStyle(isDragging ? 0xf6c96e : 0xefd08d, isDragging ? 0.24 : 0.17);
    g.fillEllipse(active.runtime.worldX, active.runtime.worldY, rx * 2, ry * 2);

    g.lineStyle(isDragging ? 2.4 : 1.9, isDragging ? 0xffe29c : 0xe5a952, 0.94);
    g.strokeEllipse(active.runtime.worldX, active.runtime.worldY, rx * 2, ry * 2);

    g.lineStyle(1.1, 0xfff8e7, 0.68);
    g.strokeEllipse(
      active.runtime.worldX,
      active.runtime.worldY,
      rx * 2 + 6,
      ry * 2 + 4,
    );

    const tagText = isDragging
      ? `${active.runtime.spec.label} · Moving`
      : `${active.runtime.spec.label} · Drag to place`;
    const tagY = Math.max(54, active.runtime.interactionRect.y - 6);
    const tagX = Math.max(110, Math.min(GAME_WIDTH - 110, active.runtime.worldX));
    this.selectionTag.setText(tagText).setPosition(tagX, tagY).setVisible(true);
  }

  private readPersistedLayout(): Readonly<Record<string, FloorPoint>> {
    try {
      const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY_25D);
      return parseFloorLayoutPositions(raw);
    } catch {
      return {};
    }
  }

  private persistCurrentLayout(): void {
    try {
      const positions: Record<string, FloorPoint> = {};
      for (const binding of this.floorBindingsList) {
        if (!binding.runtime.spec.draggable) continue;
        positions[binding.runtime.spec.id] = {
          x: binding.runtime.worldX,
          y: binding.runtime.worldY,
        };
      }
      window.localStorage.setItem(
        LAYOUT_STORAGE_KEY_25D,
        serializeFloorLayoutPositions(positions),
      );
    } catch {
      // Ignore storage errors in sandboxed iframes
    }
  }

  private getCurrentShadowTimeBand(): ShadowTimeBand {
    return resolveShadowTimeBand(
      this.atmosphere === 'evening' ? 'blue_hour' : 'midday',
    );
  }

  private redrawDebugIfEnabled(): void {
    if (!this.debugOverlay?.isEnabled()) return;
    this.debugOverlay.redraw(
      this.floorBindingsList.map((b) => b.runtime),
      this.draggedObjectId,
    );
  }

  private estimateTextureInventory(): {
    readonly count: number;
    readonly estimatedMB: number;
  } {
    const keys = this.textures.getTextureKeys();
    let count = 0;
    let totalBytes = 0;
    for (const key of keys) {
      if (key === '__DEFAULT' || key === '__MISSING' || key === '__WHITE') continue;
      const tex = this.textures.get(key);
      const src = tex?.source?.[0];
      if (!src) continue;
      count++;
      totalBytes += Math.max(1, src.width) * Math.max(1, src.height) * 4;
    }
    return {
      count,
      estimatedMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    };
  }

  private notifyStateChanged(): void {
    this.hooks.onStateChanged?.(this.getStateSnapshot());
  }
}
